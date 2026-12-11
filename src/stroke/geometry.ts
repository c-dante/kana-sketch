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

// Pair up matching points of two strokes (dynamic time warping), so a stretched or squeezed section
// lines up with its counterpart instead of shifting every later point. Returns [drawnIndex, referenceIndex] pairs.
export function align(drawn: Point[], reference: Point[]): [number, number][] {
  const rows = drawn.length;
  const cols = reference.length;
  if (rows === 0 || cols === 0) throw new Error("Cannot align an empty stroke; resample both strokes first");
  const cost = Array.from({ length: rows + 1 }, () => new Array<number>(cols + 1).fill(Infinity));
  cost[0]![0] = 0;
  for (let i = 1; i <= rows; i++)
    for (let j = 1; j <= cols; j++)
      cost[i]![j] =
        distance(drawn[i - 1]!, reference[j - 1]!) + Math.min(cost[i - 1]![j - 1]!, cost[i - 1]![j]!, cost[i]![j - 1]!);

  const pairs: [number, number][] = [];
  let i = rows;
  let j = cols;
  while (i > 0 && j > 0) {
    pairs.push([i - 1, j - 1]);
    const diagonal = cost[i - 1]![j - 1]!;
    const up = cost[i - 1]![j]!;
    const left = cost[i]![j - 1]!;
    if (diagonal <= up && diagonal <= left) {
      i--;
      j--;
    } else if (up <= left) i--;
    else j--;
  }
  return pairs.reverse();
}
