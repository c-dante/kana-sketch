import { describe, expect, it } from "vitest";
import { DAY, FULL_REVIEW_EVERY, INTERVALS, MAX_BOX, WELL_KNOWN_BOX, allChars, dueChars, fullReviewSuggested, introduce, nextUnlearned, practicePick, review } from "./leitner";

const now = 1_000_000;

describe("leitner deck", () => {
  it("makes a newly introduced card due immediately in box 1", () => {
    expect(introduce({}, "あ", now)).toEqual({ あ: { box: 1, due: now } });
  });

  it("refuses to re-introduce a card, which would wipe its progress", () => {
    expect(() => introduce({ あ: { box: 3, due: now } }, "あ", now)).toThrow(/already/);
  });

  it("promotes remembered cards and schedules them by the new box", () => {
    const deck = review({ あ: { box: 1, due: now } }, "あ", true, now);
    expect(deck.あ).toEqual({ box: 2, due: now + INTERVALS[2]! });
    expect(INTERVALS[2]).toBe(DAY);
  });

  it("caps promotion at the top box", () => {
    const deck = review({ あ: { box: MAX_BOX, due: now } }, "あ", true, now);
    expect(deck.あ?.box).toBe(MAX_BOX);
  });

  it("drops a forgotten card one box and brings it back after box 1's interval", () => {
    const deck = review({ あ: { box: 4, due: now } }, "あ", false, now);
    expect(deck.あ).toEqual({ box: 3, due: now + INTERVALS[1]! });
  });

  it("keeps a forgotten box 1 card in box 1", () => {
    expect(review({ あ: { box: 1, due: now } }, "あ", false, now).あ?.box).toBe(1);
  });

  it("promotes a relearned card back to its old box once it comes due", () => {
    const forgotten = review({ あ: { box: MAX_BOX, due: now } }, "あ", false, now);
    const later = now + INTERVALS[1]!;
    expect(review(forgotten, "あ", true, later).あ).toEqual({ box: MAX_BOX, due: later + INTERVALS[MAX_BOX]! });
  });

  it("brings nothing back more than a week after it was last seen", () => {
    expect(Math.max(...Object.values(INTERVALS))).toBeLessThanOrEqual(7 * DAY);
  });

  it("restarts a card's interval without promoting it when remembered before it is due", () => {
    const deck = review({ あ: { box: 3, due: now + DAY } }, "あ", true, now);
    expect(deck.あ).toEqual({ box: 3, due: now + INTERVALS[3]! });
  });

  it("still demotes a card that is forgotten before it is due", () => {
    const deck = review({ あ: { box: 3, due: now + DAY } }, "あ", false, now);
    expect(deck.あ?.box).toBe(2);
  });

  it("rejects reviewing a card that was never introduced", () => {
    expect(() => review({}, "あ", true, now)).toThrow(/introduce/);
  });

  it("lists only due cards, most overdue first", () => {
    const deck = {
      あ: { box: 2, due: now - 10 },
      い: { box: 1, due: now - 500 },
      う: { box: 3, due: now + 1 },
    };
    expect(dueChars(deck, now)).toEqual(["い", "あ"]);
  });

  it("picks practice cards that have gone longest relative to their interval, so every box comes back", () => {
    const seen = (box: number, ago: number) => ({ box, due: now - ago + INTERVALS[box]! });
    const deck = {
      あ: seen(5, 30 * DAY),
      い: seen(1, 1000),
      う: seen(3, 2 * DAY),
      え: seen(2, 2 * DAY),
    };
    expect(practicePick(deck, 3, now).sort()).toEqual(["あ", "う", "え"].sort());
  });

  describe("practice mix", () => {
    const seen = (box: number, ago: number) => ({ box, due: now - ago + INTERVALS[box]! });
    const weak = "かきくけこさしすせそ";
    const known = "たちつてと";
    const deck = Object.fromEntries([
      ...[...weak].map((char) => [char, seen(1, DAY)]),
      ...[...known].map((char) => [char, seen(MAX_BOX, DAY)]),
    ]);

    it("saves slots for well-known characters even when weaker ones are far staler", () => {
      const picked = practicePick(deck, 10, now);
      expect(picked.filter((char) => known.includes(char))).toHaveLength(3);
      expect(picked.filter((char) => weak.includes(char))).toHaveLength(7);
    });

    it("samples different well-known characters across sessions", () => {
      const seenKnown = new Set<string>();
      for (let i = 0; i < 50; i++) practicePick(deck, 10, now).forEach((char) => known.includes(char) && seenKnown.add(char));
      expect(seenKnown.size).toBe(known.length);
    });

    it("fills unused well-known slots with the stalest characters", () => {
      const small = { あ: seen(WELL_KNOWN_BOX, DAY), い: seen(1, DAY), う: seen(1, 2 * DAY), え: seen(2, 3 * DAY), お: seen(2, 0) };
      expect(practicePick(small, 4, now).sort()).toEqual(["あ", "い", "う", "え"].sort());
    });

    it("never repeats a character and returns the whole deck when it is smaller than the session", () => {
      const picked = practicePick(deck, 100, now);
      expect(new Set(picked).size).toBe(picked.length);
      expect(picked).toHaveLength(weak.length + known.length);
    });
  });

  it("lists every learned character once for a full review", () => {
    const deck = { あ: { box: 1, due: now }, い: { box: 5, due: now + DAY }, う: { box: 3, due: now - DAY } };
    expect(allChars(deck).sort()).toEqual(["あ", "い", "う"].sort());
  });

  it("suggests a full review when there has never been one or the last is a week old", () => {
    expect(fullReviewSuggested(undefined, now)).toBe(true);
    expect(fullReviewSuggested(now - FULL_REVIEW_EVERY + 1, now)).toBe(false);
    expect(fullReviewSuggested(now - FULL_REVIEW_EVERY, now)).toBe(true);
  });

  it("picks the first character in lesson order that is not in the deck", () => {
    expect(nextUnlearned(["あ", "い", "う"], { あ: { box: 1, due: now } })).toBe("い");
    expect(nextUnlearned(["あ"], { あ: { box: 1, due: now } })).toBeUndefined();
  });
});
