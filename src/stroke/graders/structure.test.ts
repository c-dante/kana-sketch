import { existsSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { crossings, type Point } from "../geometry";
import { applyFix } from "../marks";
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

const examplePath = (file: string) => new URL(`../../../examples/${file}`, import.meta.url);

const example = (file: string) => JSON.parse(readFileSync(examplePath(file), "utf8"));

// Saved drawings stay on the machine that drew them, so tests built on one skip where it isn't present.
const withExample = (file: string) => it.skipIf(!existsSync(examplePath(file)));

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

  it("notes a stroke that should cross an earlier one, with a nudge of the learner's stroke that makes it cross", () => {
    const short = line({ x: 55, y: 35 }, { x: 55, y: 95 });
    const note = judge(short, [horizontal], cross).notes.find((n) => n.message === "This should cross stroke 1.");
    expect(note?.fix).toBeDefined();
    expect(crossings(applyFix(short, note!.fix!), horizontal)).not.toEqual([]);
  });

  it("accepts a bar at a different slant but says so", () => {
    const tilted = line({ x: 20, y: 15 }, { x: 85, y: 53 });
    const verdict = judge(tilted, [], [horizontal]);
    expect(verdict.ok).toBe(true);
    expect(verdict.notes.map((n) => n.message)).toContain("Tilt this a little anticlockwise to match the guide.");
  });

  it("lets a tick leave off its flick, or be written as just the flick when that's its longer side, but not as the short side", () => {
    const hooked = [...line({ x: 40, y: 40 }, { x: 62, y: 56 }), ...line({ x: 62, y: 56 }, { x: 55, y: 58 }, 5).slice(1)];
    expect(judge(line({ x: 40, y: 40 }, { x: 62, y: 56 }, 4), [], [hooked]).ok).toBe(true);
    expect(judge(line({ x: 62, y: 56 }, { x: 52, y: 59 }, 4), [], [hooked]).ok).toBe(false);
    const checkMark = [...line({ x: 40, y: 40 }, { x: 42, y: 50 }, 5), ...line({ x: 42, y: 50 }, { x: 62, y: 40 }).slice(1)];
    expect(judge(line({ x: 42, y: 50 }, { x: 62, y: 40 }, 4), [], [checkMark]).ok).toBe(true);
  });

  it("flags a stroke drawn backwards", () => {
    expect(judge([...horizontal].reverse(), [], cross)).toMatchObject({ ok: false, reason: "direction" });
  });

  it("flags drawing a later stroke first", () => {
    expect(judge(vertical, [], cross)).toMatchObject({
      ok: false,
      reason: "order",
      notes: [{ message: "That's stroke 2. Draw stroke 1 first; it starts at the circle." }],
    });
  });

  withExample("2026-12-11T02-20-21-370Z-の.json")("passes the saved の but notes its open top and its angular right side", () => {
    const saved = example("2026-12-11T02-20-21-370Z-の.json");
    const verdict = judge(saved.attempts[0].points, [], saved.references);
    expect(verdict.ok).toBe(true);
    expect(verdict.notes.map((n) => n.message)).toEqual([
      "Round this off; the guide curves smoothly here.",
      "Close this up; the stroke should meet itself here.",
    ]);
  });

  withExample("2026-12-11T03-55-44-880Z-ん.json")("doesn't call going back over a sharp point a loop, as in the saved ん", () => {
    const saved = example("2026-12-11T03-55-44-880Z-ん.json");
    expect(judge(saved.attempts[0].points, [], saved.references)).toEqual({ ok: true, notes: [] });
  });

  it("notes a stroke joining the tip of an earlier one when the guide joins it partway down, as in ク", () => {
    const first = line({ x: 50, y: 20 }, { x: 30, y: 60 });
    const second = [...line({ x: 45, y: 30 }, { x: 80, y: 30 }), ...line({ x: 80, y: 30 }, { x: 35, y: 90 })];
    const atTip = [...line({ x: 50, y: 20 }, { x: 85, y: 20 }), ...line({ x: 85, y: 20 }, { x: 40, y: 80 })];
    const messages = (drawn: Point[]) => judge(drawn, [first], [first, second]).notes.map((n) => n.message);
    const lower = second.map((p) => ({ x: p.x - 4, y: p.y + 8 }));
    expect(messages(second)).toEqual([]);
    expect(messages(lower)).toEqual([]);
    expect(messages(atTip)).toContain("Start this where the arrow points on stroke 1, not nearer its start.");
  });

  it("rejects a stroke that cuts through the one it should start on, as when テ is drawn like チ", () => {
    const stem = (top: number) => line({ x: 55, y: top }, { x: 55, y: 90 });
    const references = [horizontal, stem(30)];
    expect(judge(stem(26), [horizontal], references).ok).toBe(true);
    expect(judge(stem(5), [horizontal], references)).toMatchObject({
      ok: false,
      reason: "position",
      notes: [{ message: "Start this on stroke 1; it shouldn't cut through it." }],
    });
  });

  it("rejects a short stroke drawn far too long, as in the third of ホ, but not one drawn tiny", () => {
    const tick = (length: number) => line({ x: 30 + length * 0.1, y: 70 - length / 2 }, { x: 30 - length * 0.1, y: 70 + length / 2 });
    const references = [...cross, tick(24)];
    expect(judge(tick(65), cross, references)).toMatchObject({ ok: false, reason: "shape" });
    expect(judge(tick(8), cross, references).ok).toBe(true);
  });

  it("notes a straight stroke tilted a little, but rejects one pointing another way, as in ハ drawn nearly flat", () => {
    const first = line({ x: 39, y: 37 }, { x: 17, y: 73 });
    const references = [first, line({ x: 66, y: 36 }, { x: 94, y: 70 })];
    const tilt = "Tilt this a little clockwise to match the guide.";
    expect(judge(line({ x: 62, y: 42 }, { x: 98, y: 64 }), [first], references)).toMatchObject({ ok: true, notes: [{ message: tilt }] });
    expect(judge(line({ x: 58, y: 51 }, { x: 102, y: 55 }), [first], references)).toMatchObject({
      ok: false,
      reason: "shape",
      notes: [{ message: tilt }],
    });
  });

  it("points at a hook that curls too far instead of calling the whole stroke tilted, as in ぜ", () => {
    const path = (...corners: [number, number][]) => corners.map(([x, y]) => ({ x, y }));
    const guide = path([70, 18], [73, 27], [73, 36], [73, 46], [72, 56], [71, 65], [63, 68], [61, 66]);
    const hooked = path([77, 19], [76, 34], [73, 49], [71, 56], [65, 55], [58, 48], [58, 45]);
    const messages = judge(hooked, [], [guide]).notes.map((n) => n.message);
    expect(messages).toContain("The end curls too far here; ease it off.");
    expect(messages.join()).not.toContain("Tilt");
  });

  it("rejects a stroke that only touches one it should cross midway, as in ヌ, but not one whose end falls just short", () => {
    const bar = line({ x: 20, y: 50 }, { x: 90, y: 50 });
    const midway = [bar, line({ x: 55, y: 30 }, { x: 55, y: 75 })];
    expect(judge(line({ x: 55, y: 51 }, { x: 55, y: 90 }), [bar], midway)).toMatchObject({
      ok: false,
      reason: "position",
      notes: [{ message: "This should cross stroke 1." }],
    });
    const nearTop = [bar, line({ x: 55, y: 38 }, { x: 55, y: 100 })];
    expect(judge(line({ x: 55, y: 51 }, { x: 55, y: 104 }), [bar], nearTop).ok).toBe(true);
  });

  it("names the tilt when it's all that's wrong with a rejected short stroke, as in シ", () => {
    const first = line({ x: 39, y: 19 }, { x: 51, y: 28 });
    const references = [first, line({ x: 26, y: 42 }, { x: 38, y: 50 })];
    expect(judge(line({ x: 28, y: 38 }, { x: 34, y: 54 }), [first], references)).toMatchObject({
      ok: false,
      reason: "shape",
      notes: [{ message: "Tilt this a little anticlockwise to match the guide." }],
    });
  });
});
