import { describe, expect, it } from "vitest";
import type { Point } from "./geometry";
import { DEFAULT_GRADER, GRADERS } from "./graders";

const line = (from: Point, to: Point, steps = 20): Point[] =>
  Array.from({ length: steps + 1 }, (_, i) => ({
    x: from.x + ((to.x - from.x) * i) / steps,
    y: from.y + ((to.y - from.y) * i) / steps,
  }));

const topBar = line({ x: 30, y: 25 }, { x: 78, y: 22 });
const middleBar = line({ x: 29, y: 46 }, { x: 72, y: 43 });
const diagonal = line({ x: 78, y: 22 }, { x: 34, y: 90 });
const references = [topBar, middleBar, diagonal];

describe("stroke order across two strokes", () => {
  it("rewinds both bars of ヲ when the middle one came first", () => {
    const verdict = DEFAULT_GRADER.judge({ drawn: topBar, accepted: [middleBar], references });
    expect(verdict).toMatchObject({ ok: false, reason: "order", rewind: 1 });
  });

  for (const grader of GRADERS)
    it(`${grader.name} leaves the bars alone in the right order`, () => {
      expect(grader.judge({ drawn: middleBar, accepted: [topBar], references }).ok).toBe(true);
    });

  it("doesn't blame the previous stroke for a stroke that fits nowhere", () => {
    const scribble = line({ x: 90, y: 90 }, { x: 95, y: 60 });
    const verdict = DEFAULT_GRADER.judge({ drawn: scribble, accepted: [topBar], references });
    expect(verdict.ok).toBe(false);
    expect(verdict).not.toHaveProperty("rewind");
  });
});
