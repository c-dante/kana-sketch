export type Point = { x: number; y: number };

export const SAMPLE_COUNT = 32;

export const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);

// Redistribute a polyline into `count` points evenly spaced by arc length.
export function resample(points: Point[], count = SAMPLE_COUNT): Point[] {
  const first = points[0];
  if (!first) throw new Error("Cannot resample an empty stroke; pass at least one point");
  const total = pathLength(points);
  if (total === 0) return Array.from({ length: count }, () => ({ ...first }));

  const step = total / (count - 1);
  const result: Point[] = [{ ...first }];
  let carried = 0;
  for (let i = 1; i < points.length && result.length < count; i++) {
    let from = points[i - 1]!;
    const to = points[i]!;
    let segment = distance(from, to);
    while (carried + segment >= step && result.length < count) {
      const t = (step - carried) / segment;
      from = { x: from.x + (to.x - from.x) * t, y: from.y + (to.y - from.y) * t };
      result.push(from);
      segment = distance(from, to);
      carried = 0;
    }
    carried += segment;
  }
  while (result.length < count) result.push({ ...points[points.length - 1]! });
  return result;
}

export const pathLength = (points: Point[]) => points.slice(1).reduce((sum, p, i) => sum + distance(points[i]!, p), 0);

export function centroid(points: Point[]): Point {
  const sum = points.reduce((acc, p) => ({ x: acc.x + p.x, y: acc.y + p.y }), { x: 0, y: 0 });
  return { x: sum.x / points.length, y: sum.y / points.length };
}

export function centered(points: Point[]): Point[] {
  const c = centroid(points);
  return points.map((p) => ({ x: p.x - c.x, y: p.y - c.y }));
}

export const span = (points: Point[]) => ({ x: points.at(-1)!.x - points[0]!.x, y: points.at(-1)!.y - points[0]!.y });

// Cheapest monotonic pairing of two sequences under a cost (dynamic time warping), as [row, column] index pairs.
export function warp(rows: number, cols: number, cost: (row: number, col: number) => number): [number, number][] {
  if (rows === 0 || cols === 0) throw new Error("Cannot warp an empty sequence; resample both strokes first");
  const total = Array.from({ length: rows + 1 }, () => new Array<number>(cols + 1).fill(Infinity));
  total[0]![0] = 0;
  for (let i = 1; i <= rows; i++)
    for (let j = 1; j <= cols; j++)
      total[i]![j] = cost(i - 1, j - 1) + Math.min(total[i - 1]![j - 1]!, total[i - 1]![j]!, total[i]![j - 1]!);

  const pairs: [number, number][] = [];
  let i = rows;
  let j = cols;
  while (i > 0 && j > 0) {
    pairs.push([i - 1, j - 1]);
    const diagonal = total[i - 1]![j - 1]!;
    const up = total[i - 1]![j]!;
    const left = total[i]![j - 1]!;
    if (diagonal <= up && diagonal <= left) {
      i--;
      j--;
    } else if (up <= left) i--;
    else j--;
  }
  return pairs.reverse();
}

// Pair up matching points of two strokes, so a stretched or squeezed section lines up with its counterpart
// instead of shifting every later point. Returns [drawnIndex, referenceIndex] pairs.
export const align = (drawn: Point[], reference: Point[]) =>
  warp(drawn.length, reference.length, (i, j) => distance(drawn[i]!, reference[j]!));

// Net signed turning along a polyline in degrees; wobbles cancel out, loops add up to about 360.
export function totalTurning(points: Point[]): number {
  let total = 0;
  for (let i = 2; i < points.length; i++) {
    const a = points[i - 2]!;
    const b = points[i - 1]!;
    const c = points[i]!;
    if (distance(a, b) === 0 || distance(b, c) === 0) continue;
    let turn = Math.atan2(c.y - b.y, c.x - b.x) - Math.atan2(b.y - a.y, b.x - a.x);
    while (turn > Math.PI) turn -= 2 * Math.PI;
    while (turn < -Math.PI) turn += 2 * Math.PI;
    total += turn;
  }
  return (total * 180) / Math.PI;
}

function segmentCrossing(a: Point, b: Point, c: Point, d: Point): Point | null {
  const denominator = (b.x - a.x) * (d.y - c.y) - (b.y - a.y) * (d.x - c.x);
  if (denominator === 0) return null;
  const t = ((c.x - a.x) * (d.y - c.y) - (c.y - a.y) * (d.x - c.x)) / denominator;
  const u = ((c.x - a.x) * (b.y - a.y) - (c.y - a.y) * (b.x - a.x)) / denominator;
  if (t < 0 || t > 1 || u < 0 || u > 1) return null;
  return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t };
}

// Every point where two polylines cross each other.
export function crossings(first: Point[], second: Point[]): Point[] {
  const found: Point[] = [];
  for (let i = 1; i < first.length; i++)
    for (let j = 1; j < second.length; j++) {
      const hit = segmentCrossing(first[i - 1]!, first[i]!, second[j - 1]!, second[j]!);
      if (hit) found.push(hit);
    }
  return found;
}

export type Frame = { scale: number; offset: Point };

export const applyFrame = ({ scale, offset }: Frame, points: Point[]) =>
  points.map((p) => ({ x: p.x * scale + offset.x, y: p.y * scale + offset.y }));

// Uniform scale (kept within bounds) and shift that best map reference points onto their drawn counterparts.
export function fitFrame(pairs: { drawn: Point[]; reference: Point[] }[], bounds = { min: 0, max: Infinity }): Frame {
  const drawn = pairs.flatMap((p) => p.drawn);
  const reference = pairs.flatMap((p) => p.reference);
  if (drawn.length === 0 || drawn.length !== reference.length)
    throw new Error("fitFrame needs matching, non-empty drawn and reference points; resample each pair to the same count");
  const drawnCentre = centroid(drawn);
  const refCentre = centroid(reference);
  let across = 0;
  let spread = 0;
  reference.forEach((r, i) => {
    const d = drawn[i]!;
    across += (d.x - drawnCentre.x) * (r.x - refCentre.x) + (d.y - drawnCentre.y) * (r.y - refCentre.y);
    spread += (r.x - refCentre.x) ** 2 + (r.y - refCentre.y) ** 2;
  });
  const scale = Math.min(Math.max(spread === 0 ? 1 : across / spread, bounds.min), bounds.max);
  return { scale, offset: { x: drawnCentre.x - scale * refCentre.x, y: drawnCentre.y - scale * refCentre.y } };
}

// Heading along a polyline in degrees, unwrapped so a loop keeps counting up instead of jumping back.
export function headings(points: Point[]): number[] {
  const result: number[] = [];
  for (let i = 1; i < points.length; i++) {
    const raw = (Math.atan2(points[i]!.y - points[i - 1]!.y, points[i]!.x - points[i - 1]!.x) * 180) / Math.PI;
    const previous = result.at(-1);
    if (previous === undefined) {
      result.push(raw);
      continue;
    }
    let next = raw;
    while (next - previous > 180) next -= 360;
    while (next - previous < -180) next += 360;
    result.push(next);
  }
  return result;
}

const MAX_TILT_DEGREES = 45;

// How differently two strokes head along their length once the drawn stroke's overall tilt (up to 45°, measured
// point by point along the length) is taken out and matching parts are paired. Returns the leftover and the tilt.
export function headingGap(drawn: Point[], reference: Point[]): { gap: number; tilt: number } {
  const own = headings(drawn);
  const ref = headings(reference);
  const mean = (pairs: [number, number][], value: (i: number, j: number) => number) =>
    pairs.reduce((sum, [i, j]) => sum + value(i, j), 0) / pairs.length;
  const alongLength = own.map((_, i): [number, number] => [i, Math.round((i * (ref.length - 1)) / Math.max(own.length - 1, 1))]);
  const rawTilt = mean(alongLength, (i, j) => own[i]! - ref[j]!);
  const tilt = Math.max(-MAX_TILT_DEGREES, Math.min(MAX_TILT_DEGREES, rawTilt));
  const leftover = (i: number, j: number) => Math.abs(own[i]! - tilt - ref[j]!);
  return { gap: mean(warp(own.length, ref.length, leftover), leftover), tilt };
}

// Rotate a polyline about its own centre by `degrees` (positive turns the same way as screen headings).
export function rotate(points: Point[], degrees: number): Point[] {
  const c = centroid(points);
  const angle = (degrees * Math.PI) / 180;
  const [cos, sin] = [Math.cos(angle), Math.sin(angle)];
  return points.map((p) => ({
    x: c.x + (p.x - c.x) * cos - (p.y - c.y) * sin,
    y: c.y + (p.x - c.x) * sin + (p.y - c.y) * cos,
  }));
}
