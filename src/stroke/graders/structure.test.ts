import { describe, expect, it } from "vitest";
import type { Point } from "../geometry";
import { structureGrader } from "./structure";

const line = (from: Point, to: Point, steps = 20): Point[] =>
  Array.from({ length: steps + 1 }, (_, i) => ({
    x: from.x + ((to.x - from.x) * i) / steps,
    y: from.y + ((to.y - from.y) * i) / steps,
  }));

const shrink = (points: Point[], scale: number, shift: Point) =>
  points.map((p) => ({ x: p.x * scale + shift.x, y: p.y * scale + shift.y }));

const wobble = (points: Point[], amount: number): Point[] =>
  points.map((p, i) => ({ x: p.x + Math.sin(i) * amount, y: p.y + Math.cos(i * 1.3) * amount }));

// A stroke heading down that ends by curling round into a loop, like the end of ね.
const looped = (): Point[] => {
  const down = line({ x: 50, y: 20 }, { x: 50, y: 70 });
  const loop = Array.from({ length: 30 }, (_, i) => {
    const angle = Math.PI + (i / 29) * Math.PI * 2.2;
    return { x: 62 + 12 * Math.cos(angle), y: 70 - 12 * Math.sin(angle) };
  });
  return [...down, ...loop];
};

const horizontal = line({ x: 20, y: 30 }, { x: 90, y: 30 });
const vertical = line({ x: 55, y: 15 }, { x: 55, y: 95 });
const cross = [horizontal, vertical];

const judge = (drawn: Point[], accepted: Point[][], references: Point[][]) =>
  structureGrader.judge({ drawn, accepted, references });

describe("structure grader", () => {
  it("accepts a whole character drawn small and off in a corner, without notes", () => {
    const small = cross.map((stroke) => wobble(shrink(stroke, 0.5, { x: 50, y: 50 }), 0.8));
    expect(judge(small[0]!, [], cross)).toEqual({ ok: true, notes: [] });
    expect(judge(small[1]!, [small[0]!], cross)).toEqual({ ok: true, notes: [] });
  });

  it("rejects a stroke that skips the loop the guide ends with", () => {
    const plain = line({ x: 50, y: 20 }, { x: 74, y: 80 });
    const verdict = judge(plain, [], [looped()]);
    expect(verdict).toMatchObject({ ok: false, reason: "shape" });
  });

  it("notes a stroke that should cross an earlier one, and circles where", () => {
    const short = line({ x: 55, y: 35 }, { x: 55, y: 95 });
    const verdict = judge(short, [horizontal], cross);
    expect(verdict.notes.map((n) => n.message)).toContain("This should cross stroke 1.");
    expect(verdict.notes.find((n) => n.message.includes("cross"))?.mark?.at.y).toBeCloseTo(30, 0);
  });

  it("accepts a bar at a different slant but says so", () => {
    const tilted = line({ x: 20, y: 15 }, { x: 85, y: 53 });
    const verdict = judge(tilted, [], [horizontal]);
    expect(verdict.ok).toBe(true);
    expect(verdict.notes.map((n) => n.message)).toContain("Match the guide's slant.");
  });

  it("flags a stroke drawn backwards", () => {
    expect(judge([...horizontal].reverse(), [], cross)).toMatchObject({ ok: false, reason: "direction" });
  });

  it("flags drawing a later stroke first", () => {
    expect(judge(vertical, [], cross)).toMatchObject({ ok: false, reason: "order" });
  });
});
