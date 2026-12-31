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

const heading = (from: Point, to: Point) => (Math.atan2(to.y - from.y, to.x - from.x) * 180) / Math.PI;

const wrapDegrees = (degrees: number) => ((((degrees + 180) % 360) + 360) % 360) - 180;

const headings = (points: Point[]) => points.slice(1).map((p, i) => heading(points[i]!, p));

function circularMean(degrees: number[]): number {
  const radians = degrees.map((d) => (d * Math.PI) / 180);
  const x = radians.reduce((sum, r) => sum + Math.cos(r), 0);
  const y = radians.reduce((sum, r) => sum + Math.sin(r), 0);
  return (Math.atan2(y, x) * 180) / Math.PI;
}

// How sharply a polyline turns at each point: the net turn across the `span` steps either side, in degrees.
export function localTurns(points: Point[], span = 1): number[] {
  const turns = points.map((p, k) => {
    const before = points[k - 1];
    const after = points[k + 1];
    if (!before || !after || distance(before, p) === 0 || distance(p, after) === 0) return 0;
    return wrapDegrees(heading(p, after) - heading(before, p));
  });
  return points.map((_, k) => Math.abs(turns.slice(Math.max(k - span, 0), k + span + 1).reduce((sum, t) => sum + t, 0)));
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

// Loops a polyline makes by crossing itself: where each closes, and the area it encloses.
export function selfLoops(points: Point[]): { at: Point; area: number }[] {
  const found: { at: Point; area: number }[] = [];
  for (let i = 1; i < points.length; i++)
    for (let j = i + 2; j < points.length; j++) {
      const at = segmentCrossing(points[i - 1]!, points[i]!, points[j - 1]!, points[j]!);
      if (!at) continue;
      const ring = [at, ...points.slice(i, j)];
      const twice = ring.reduce((sum, p, k) => {
        const q = ring[(k + 1) % ring.length]!;
        return sum + p.x * q.y - q.x * p.y;
      }, 0);
      found.push({ at, area: Math.abs(twice) / 2 });
    }
  return found;
}

// The point on a polyline closest to `point`.
export function nearestOnPolyline(point: Point, line: Point[]): Point {
  if (line.length === 0) throw new Error("nearestOnPolyline needs a polyline with at least one point");
  let best = line[0]!;
  for (let k = 1; k < line.length; k++) {
    const [a, b] = [line[k - 1]!, line[k]!];
    const length = (b.x - a.x) ** 2 + (b.y - a.y) ** 2;
    const t = length === 0 ? 0 : Math.max(0, Math.min(1, ((point.x - a.x) * (b.x - a.x) + (point.y - a.y) * (b.y - a.y)) / length));
    const candidate = { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t };
    if (distance(point, candidate) < distance(point, best)) best = candidate;
  }
  return best;
}

export type Frame = { scale: number; offset: Point };

export const applyFrame = ({ scale, offset }: Frame, points: Point[]) =>
  points.map((p) => ({ x: p.x * scale + offset.x, y: p.y * scale + offset.y }));

// Uniform scale (kept within bounds) and shift that best map reference points onto their drawn counterparts,
// each pair counting by its weight.
export function fitFrame(
  pairs: { drawn: Point[]; reference: Point[]; weight: number }[],
  bounds = { min: 0, max: Infinity },
): Frame {
  const points = pairs.flatMap(({ drawn, reference, weight }) => {
    if (drawn.length === 0 || drawn.length !== reference.length)
      throw new Error("fitFrame needs matching, non-empty drawn and reference points; resample each pair to the same count");
    if (!(weight > 0)) throw new Error(`fitFrame weights must be positive, got ${weight}; weigh each pair by its length`);
    return drawn.map((d, i) => ({ d, r: reference[i]!, w: weight / drawn.length }));
  });
  if (points.length === 0) throw new Error("fitFrame needs at least one pair of strokes");
  const total = points.reduce((sum, p) => sum + p.w, 0);
  const weighted = (pick: (p: (typeof points)[number]) => Point) => ({
    x: points.reduce((sum, p) => sum + pick(p).x * p.w, 0) / total,
    y: points.reduce((sum, p) => sum + pick(p).y * p.w, 0) / total,
  });
  const drawnCentre = weighted((p) => p.d);
  const refCentre = weighted((p) => p.r);
  let across = 0;
  let spread = 0;
  for (const { d, r, w } of points) {
    across += w * ((d.x - drawnCentre.x) * (r.x - refCentre.x) + (d.y - drawnCentre.y) * (r.y - refCentre.y));
    spread += w * ((r.x - refCentre.x) ** 2 + (r.y - refCentre.y) ** 2);
  }
  const scale = Math.min(Math.max(spread === 0 ? 1 : across / spread, bounds.min), bounds.max);
  return { scale, offset: { x: drawnCentre.x - scale * refCentre.x, y: drawnCentre.y - scale * refCentre.y } };
}

// Centre a stroke and divide out its size, so only its shape is left.
export function sizeless(points: Point[]): Point[] {
  const own = centered(points);
  const radius = Math.sqrt(own.reduce((sum, p) => sum + p.x ** 2 + p.y ** 2, 0) / own.length);
  return radius === 0 ? own : own.map((p) => ({ x: p.x / radius, y: p.y / radius }));
}

// The average gap between matching parts of two strokes once both are centred and the same size.
export function shapeGap(drawn: Point[], reference: Point[]): number {
  const own = sizeless(drawn);
  const ref = sizeless(reference);
  const pairs = align(own, ref);
  return pairs.reduce((sum, [i, j]) => sum + distance(own[i]!, ref[j]!), 0) / pairs.length;
}

const MAX_TILT_DEGREES = 45;

// How differently two strokes head along their length once the drawn stroke's overall tilt (up to 45°, measured
// point by point along the length) is taken out and matching parts are paired. Returns the leftover and the tilt.
export function headingGap(drawn: Point[], reference: Point[]): { gap: number; tilt: number } {
  const own = headings(drawn);
  const ref = headings(reference);
  const alongLength = own.map((_, i) => wrapDegrees(own[i]! - ref[Math.round((i * (ref.length - 1)) / Math.max(own.length - 1, 1))]!));
  const rawTilt = circularMean(alongLength);
  const tilt = Math.max(-MAX_TILT_DEGREES, Math.min(MAX_TILT_DEGREES, rawTilt));
  const leftover = (i: number, j: number) => Math.abs(wrapDegrees(own[i]! - tilt - ref[j]!));
  const pairs = warp(own.length, ref.length, leftover);
  return { gap: pairs.reduce((sum, [i, j]) => sum + leftover(i, j), 0) / pairs.length, tilt };
}

// The median tilt between paired points of two strokes, which one long hook or tail can't skew as it does an average.
export function medianTilt(drawn: Point[], reference: Point[], pairs: [number, number][]): number {
  const own = headings(drawn);
  const ref = headings(reference);
  const at = (values: number[], k: number) => values[Math.min(k, values.length - 1)]!;
  const tilts = pairs.map(([i, j]) => wrapDegrees(at(own, i) - at(ref, j))).sort((a, b) => a - b);
  return tilts[Math.floor(tilts.length / 2)]!;
}

// How differently two strokes head over their last part, `share` of their length.
export function endHeadingGap(drawn: Point[], reference: Point[], share: number): number {
  const last = (points: Point[]) => heading(points[Math.floor((points.length - 1) * (1 - share))]!, points.at(-1)!);
  return Math.abs(wrapDegrees(last(drawn) - last(reference)));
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
