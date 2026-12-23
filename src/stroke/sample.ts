import { resample, type Point } from "./geometry.ts";

const POINTS_PER_PATH = 64;
const STEPS_PER_CURVE = 32;
const TOKENS = /[a-zA-Z]|[-+]?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?/gi;
const cache = new Map<string, Point[]>();

type Pen = { at: Point; control: Point };

type Segment = { count: number; controls: (numbers: number[], pen: Pen, from: Point) => [Point, Point, Point] };

const straight = (from: Point, to: Point): [Point, Point, Point] => [from, to, to];

// Each path command as a cubic curve: how many numbers it takes, and its two control points and end.
const SEGMENTS: Record<string, Segment> = {
  L: { count: 2, controls: ([x, y], { at }, from) => straight(at, { x: from.x + x!, y: from.y + y! }) },
  H: { count: 1, controls: ([x], { at }, from) => straight(at, { x: from.x + x!, y: at.y }) },
  V: { count: 1, controls: ([y], { at }, from) => straight(at, { x: at.x, y: from.y + y! }) },
  C: {
    count: 6,
    controls: ([x1, y1, x2, y2, x, y], _, from) => [
      { x: from.x + x1!, y: from.y + y1! },
      { x: from.x + x2!, y: from.y + y2! },
      { x: from.x + x!, y: from.y + y! },
    ],
  },
  S: {
    count: 4,
    controls: ([x2, y2, x, y], { at, control }, from) => [
      { x: 2 * at.x - control.x, y: 2 * at.y - control.y },
      { x: from.x + x2!, y: from.y + y2! },
      { x: from.x + x!, y: from.y + y! },
    ],
  },
};

function onCurve(p0: Point, [p1, p2, p3]: [Point, Point, Point], t: number): Point {
  const u = 1 - t;
  const blend = (axis: "x" | "y") =>
    u ** 3 * p0[axis] + 3 * u * u * t * p1[axis] + 3 * u * t * t * p2[axis] + t ** 3 * p3[axis];
  return { x: blend("x"), y: blend("y") };
}

function trace(d: string): Point[] {
  const tokens = d.match(TOKENS) ?? [];
  const points: Point[] = [];
  let pen: Pen = { at: { x: 0, y: 0 }, control: { x: 0, y: 0 } };
  let command = "";
  let next = 0;
  const take = (count: number) => {
    const numbers = tokens.slice(next, next + count).map(Number);
    if (numbers.length < count || numbers.some(Number.isNaN))
      throw new Error(`Stroke path "${d}" is cut short after "${command}"; fix it in src/data/strokes.json`);
    next += count;
    return numbers;
  };
  while (next < tokens.length) {
    if (/[a-z]/i.test(tokens[next]!)) command = tokens[next++]!;
    const kind = command.toUpperCase();
    const from = command === kind ? { x: 0, y: 0 } : pen.at;
    if (kind === "M") {
      const [x, y] = take(2);
      const at = { x: from.x + x!, y: from.y + y! };
      pen = { at, control: at };
      points.push(at);
      command = command === "M" ? "L" : "l";
      continue;
    }
    const segment = SEGMENTS[kind];
    if (!segment) throw new Error(`Stroke path "${d}" uses "${command}"; redraw it with only M, L, H, V, C and S commands`);
    const curve = segment.controls(take(segment.count), pen, from);
    for (let k = 1; k <= STEPS_PER_CURVE; k++) points.push(onCurve(pen.at, curve, k / STEPS_PER_CURVE));
    pen = { at: curve[2], control: kind === "C" || kind === "S" ? curve[1] : curve[2] };
  }
  return points;
}

// Turn SVG path data into evenly spaced points, without a browser so tests and tools can use it too.
export function samplePath(d: string): Point[] {
  const cached = cache.get(d);
  if (cached) return cached;
  const points = resample(trace(d), POINTS_PER_PATH);
  cache.set(d, points);
  return points;
}
