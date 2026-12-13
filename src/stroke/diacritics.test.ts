import { describe, expect, it } from "vitest";
import type { Point } from "./geometry";
import type { Diacritics } from "./grader";
import { GRADERS } from "./graders";

const line = (from: Point, to: Point, steps = 12): Point[] =>
  Array.from({ length: steps + 1 }, (_, i) => ({ x: from.x + ((to.x - from.x) * i) / steps, y: from.y + ((to.y - from.y) * i) / steps }));

const arc = (centre: Point, radius: { x: number; y: number }, fromDegrees: number, sweepDegrees: number): Point[] =>
  Array.from({ length: 25 }, (_, i) => {
    const angle = ((fromDegrees + (sweepDegrees * i) / 24) * Math.PI) / 180;
    return { x: centre.x + radius.x * Math.cos(angle), y: centre.y + radius.y * Math.sin(angle) };
  });

const base = [line({ x: 15, y: 40 }, { x: 70, y: 40 }, 20), line({ x: 40, y: 20 }, { x: 40, y: 95 }, 20)];
const dakuten = [line({ x: 78, y: 18 }, { x: 86, y: 27 }), line({ x: 88, y: 14 }, { x: 96, y: 23 })];
const handakuten = [arc({ x: 86, y: 22 }, { x: 6, y: 6 }, 90, 360)];

const judgeAll = (references: Point[][], diacritics: Diacritics, drawn: Point[], marksSoFar: Point[][] = []) =>
  GRADERS.map((grader) => grader.judge({ drawn, accepted: [...base, ...marksSoFar], references, diacritics }));

describe("diacritic marks, whichever grader is chosen", () => {
  const voiced = [...base, ...dakuten];
  const dakutenMarks: Diacritics = { kind: "dakuten", first: 2 };

  it("accepts two short dashes beside each other, drawn either way", () => {
    expect(judgeAll(voiced, dakutenMarks, dakuten[0]!).map((j) => j.ok)).toEqual([true, true]);
    expect(judgeAll(voiced, dakutenMarks, [...dakuten[1]!].reverse(), [dakuten[0]!]).map((j) => j.ok)).toEqual([true, true]);
  });

  it("rejects a second dash that crosses the first", () => {
    const crossing = line({ x: 78, y: 27 }, { x: 87, y: 17 });
    for (const verdict of judgeAll(voiced, dakutenMarks, crossing, [dakuten[0]!]))
      expect(verdict).toMatchObject({ ok: false, notes: [{ message: "The two marks shouldn't cross." }] });
  });

  it("rejects a dash about as long as a short stroke of the kana, like the third stroke of か", () => {
    const long = line({ x: 74, y: 10 }, { x: 94, y: 32 });
    for (const verdict of judgeAll(voiced, dakutenMarks, long)) expect(verdict).toMatchObject({ ok: false, reason: "shape" });
  });

  const semiVoiced = [...base, ...handakuten];
  const handakutenMark: Diacritics = { kind: "handakuten", first: 2 };

  it("accepts anything roughly round for ゜: either direction, any start, squashed, or not quite closed", () => {
    const circles = [
      arc({ x: 86, y: 22 }, { x: 6, y: 6 }, 0, 360),
      arc({ x: 86, y: 22 }, { x: 6, y: 6 }, 200, -360),
      arc({ x: 85, y: 23 }, { x: 7, y: 4 }, 270, 340),
      arc({ x: 87, y: 21 }, { x: 5, y: 6 }, 45, 300),
    ];
    for (const circle of circles) expect(judgeAll(semiVoiced, handakutenMark, circle).map((j) => j.ok)).toEqual([true, true]);
  });

  it("rejects a ゜ that isn't round: a dash, or a tick", () => {
    const notRound = [line({ x: 80, y: 22 }, { x: 92, y: 22 }), [...line({ x: 80, y: 16 }, { x: 86, y: 28 }), ...line({ x: 86, y: 28 }, { x: 92, y: 16 })]];
    for (const drawn of notRound)
      for (const verdict of judgeAll(semiVoiced, handakutenMark, drawn))
        expect(verdict).toMatchObject({ ok: false, notes: [{ message: "Draw a small circle here." }] });
  });
});
