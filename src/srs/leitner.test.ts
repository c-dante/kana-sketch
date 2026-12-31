import { describe, expect, it } from "vitest";
import { DAY, INTERVALS, LOOK_AHEAD, MAX_BOX, dueChars, introduce, nextUnlearned, review } from "./leitner";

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
      う: { box: 3, due: now + LOOK_AHEAD + 1 },
    };
    expect(dueChars(deck, now)).toEqual(["い", "あ"]);
  });

  it("brings cards missed moments apart back together, each moving up when remembered", () => {
    const deck = { あ: { box: 1, due: now }, い: { box: 1, due: now + LOOK_AHEAD } };
    expect(dueChars(deck, now - 1)).toEqual([]);
    expect(dueChars(deck, now)).toEqual(["あ", "い"]);
    expect(review(deck, "い", true, now).い?.box).toBe(2);
  });

  it("picks the first character in lesson order that is not in the deck", () => {
    expect(nextUnlearned(["あ", "い", "う"], { あ: { box: 1, due: now } })).toBe("い");
    expect(nextUnlearned(["あ"], { あ: { box: 1, due: now } })).toBeUndefined();
  });
});
