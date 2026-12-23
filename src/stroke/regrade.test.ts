import { describe, expect, it } from "vitest";
import type { Point } from "./geometry";
import { GRADERS } from "./graders";
import { regrade } from "./regrade";

const line = (from: Point, to: Point, steps = 20): Point[] =>
  Array.from({ length: steps + 1 }, (_, i) => ({
    x: from.x + ((to.x - from.x) * i) / steps,
    y: from.y + ((to.y - from.y) * i) / steps,
  }));

const horizontal = line({ x: 20, y: 30 }, { x: 90, y: 30 });
const vertical = line({ x: 55, y: 15 }, { x: 55, y: 95 });

describe("regrading a sketch with another grader", () => {
  for (const grader of GRADERS)
    it(`keeps a rejected stroke in place, so ${grader.name} judges the next one as the stroke it is`, () => {
      const graded = regrade(grader, [[...horizontal].reverse(), vertical], { references: [horizontal, vertical] });
      expect(graded.map((g) => g.judgement.ok)).toEqual([false, true]);
    });

  it("ignores strokes past the character's count", () => {
    expect(regrade(GRADERS[0]!, [horizontal, vertical, vertical], { references: [horizontal, vertical] })).toHaveLength(2);
  });
});
