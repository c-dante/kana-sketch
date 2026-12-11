import { centroid, rotate, type Point } from "./geometry";
import type { Fix, Mark } from "./grader";

const SPOT_RADIUS = 3.5;
const HEAD = 3;
const TURN_RADIUS = 7;
const TURN_SWEEP_DEGREES = 100;

const radians = (degrees: number) => (degrees * Math.PI) / 180;

const ring = ({ x, y }: Point, r: number) => `M${x + r},${y}A${r},${r} 0 1 0 ${x - r},${y}A${r},${r} 0 1 0 ${x + r},${y}`;

// Two short lines at `tip`, pointing along `heading` (radians).
function head(tip: Point, heading: number): string {
  const wing = (side: number) => ({
    x: tip.x - HEAD * Math.cos(heading + side * 0.5),
    y: tip.y - HEAD * Math.sin(heading + side * 0.5),
  });
  const [left, right] = [wing(1), wing(-1)];
  return `M${left.x},${left.y}L${tip.x},${tip.y}L${right.x},${right.y}`;
}

// SVG path data for a mark in pad units, so the canvas (via Path2D) and the review page draw the same icon.
export function markPath(mark: Mark): string {
  if (mark.kind === "spot") return ring(mark.at, SPOT_RADIUS);
  if (mark.kind === "arrow") {
    const { from, to } = mark;
    return `M${from.x},${from.y}L${to.x},${to.y}${head(to, Math.atan2(to.y - from.y, to.x - from.x))}`;
  }
  const direction = Math.sign(mark.degrees) || 1;
  const start = radians(-90 - (direction * TURN_SWEEP_DEGREES) / 2);
  const end = start + direction * radians(TURN_SWEEP_DEGREES);
  const point = (angle: number) => ({ x: mark.at.x + TURN_RADIUS * Math.cos(angle), y: mark.at.y + TURN_RADIUS * Math.sin(angle) });
  const [a, b] = [point(start), point(end)];
  return `M${a.x},${a.y}A${TURN_RADIUS},${TURN_RADIUS} 0 0 ${direction > 0 ? 1 : 0} ${b.x},${b.y}${head(b, end + (direction * Math.PI) / 2)}`;
}

// The learner's stroke with `amount` (0 to 1) of a fix applied, turning and scaling about its own centre.
export function applyFix(points: Point[], fix: Fix, amount = 1): Point[] {
  if (amount < 0 || amount > 1) throw new Error(`applyFix amount must be between 0 and 1, got ${amount}`);
  if (fix.kind === "rotate") return rotate(points, fix.degrees * amount);
  if (fix.kind === "shift") return points.map((p) => ({ x: p.x + fix.by.x * amount, y: p.y + fix.by.y * amount }));
  const c = centroid(points);
  const factor = 1 + (fix.factor - 1) * amount;
  return points.map((p) => ({ x: c.x + (p.x - c.x) * factor, y: c.y + (p.y - c.y) * factor }));
}
