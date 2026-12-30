import {
  align,
  applyFrame,
  centroid,
  crossings,
  distance,
  endHeadingGap,
  nearestOnPolyline,
  fitFrame,
  headingGap,
  localTurns,
  medianTilt,
  pathLength,
  resample,
  rotate,
  selfLoops,
  shapeGap,
  sizeless,
  type Frame,
  type Point,
} from "../geometry";
import { applyFix } from "../marks";
import { expectedStroke, type Check, type Grader, type Judgement, type Mark, type Note, type StartAxis, type StrokeInput } from "../grader";

export const LIMITS = {
  scale: { min: 0.35, max: 2.2 },
  shapeGap: 0.45,
  flickShapeGap: 0.55,
  headingGapDegrees: 18,
  headingLeewayDegrees: 25,
  placement: { note: 0.12, reject: 0.3 },
  length: { min: 0.6, max: 1.6, reject: { min: 0.4, max: 2.2 } },
  slantDegrees: { straight: 17, curved: 25, reject: 35 },
  straightness: 0.95,
  endCurl: { share: 0.15, degrees: 45 },
  minDetailLength: 40,
  reach: 0.75,
  minCurveLength: 25,
  minShapeLength: 12,
  reversedRatio: 0.6,
  corner: { minDegrees: 75, marginDegrees: 45, smoothDegrees: 45, span: 2, slack: 4, endTrim: 6, tailOverlap: 0.1 },
  join: { guide: 0.04, drawn: 0.05, foldBack: 0.5, tip: 0.05, along: { atTip: 0.15, inside: 0.3 }, cutThrough: 0.15 },
  loopSize: 0.08,
  crossing: { nearEnd: 0.06, overshoot: 0.05, midway: 0.25 },
  flick: { minDegrees: 90 },
  legs: { ratio: 1.8, minShare: 0.3 },
  startLine: 0.15,
};

const DETAIL_COUNT = 64;

const UNITS = 109;
const MIDDLE = UNITS / 2;
const SHAPE_VIEW_SCALE = 25;

// `whose` end touches: this stroke's, or the earlier stroke's. `from` → `to` is how this stroke would move to close the gap.
type Touch = {
  stroke: number;
  whose: "this" | "earlier";
  end: "start" | "end";
  from: Point;
  to: Point;
  reference: number;
  drawn: number;
  // For this stroke's end on the earlier one: how far along the earlier stroke it meets, 0 at its start and 1 at its end.
  along: { reference: number; drawn: number; target: Point } | null;
};

type Corner = { at: Point; along: number; drawn: number; reference: number };

type Measurement = {
  frame: Frame;
  expected: Point[];
  isDot: boolean;
  isShort: boolean;
  forwardEnds: number;
  reversedEnds: number;
  shapeGap: number | null;
  heading: { gap: number; tilt: number } | null;
  placement: number;
  lengthRatio: number | null;
  slant: number | null;
  slantLimit: number;
  isStraight: boolean;
  // The average tilt is past the limit only because the end curls away; the rest of the stroke isn't tilted.
  endCurls: boolean;
  loops: { drawn: Point[]; reference: Point[] } | null;
  reach: { reference: number; drawn: number } | null;
  corners: { angular: Corner | null; rounded: Corner | null } | null;
  join: { at: Point; gap: [Point, Point]; reference: number; drawn: number } | null;
  touches: Touch[];
  // `midway`: the guide crosses around this stroke's middle, so a miss is a different shape, not an end falling short.
  crossings: { stroke: number; drawn: Point[]; reference: Point[]; midway: boolean; toward: { from: Point; to: Point } }[];
  flick: "none" | "matched" | "left off";
  // Where the left-off flick's tip would be on the learner's character.
  flickTip: Point | null;
  // For a stroke with one sharp corner: how long the part after it is next to the part before.
  legs: { drawn: number; reference: number } | null;
  start: StartLine | null;
};

// How far off the line from the previous stroke's start this stroke starts, as a share of the character's size, for kana
// whose starts line up; `to` is where it would be on the line.
type StartLine = { axis: StartAxis; off: number; to: Point };

// How far along each stroke the other's end is reached once matched up: 1 means both finish together.
function reach(drawn: Point[], expected: Point[]): { reference: number; drawn: number } {
  const pairs = align(drawn, expected);
  const lastDrawn = Math.min(...pairs.filter(([i]) => i === drawn.length - 1).map(([, j]) => j));
  const lastReference = Math.min(...pairs.filter(([, j]) => j === expected.length - 1).map(([i]) => i));
  return { reference: lastDrawn / (expected.length - 1), drawn: lastReference / (drawn.length - 1) };
}

const partners = (pairs: [number, number][], side: 0 | 1, index: number) =>
  pairs.filter((pair) => pair[side] === index).map((pair) => pair[1 - side]!);

const nearby = (indices: number[], count: number, spread: number) =>
  [...new Set(indices.flatMap((k) => Array.from({ length: spread * 2 + 1 }, (_, d) => k - spread + d)))].filter(
    (k) => k >= 0 && k < count,
  );

// The worst corner mismatch: a drawn corner where the guide curves smoothly, or a guide corner the drawing rounds off.
function corners(drawnPoints: Point[], expectedPoints: Point[]): { angular: Corner | null; rounded: Corner | null } {
  const drawn = resample(drawnPoints, DETAIL_COUNT);
  const expected = resample(expectedPoints, DETAIL_COUNT);
  const { minDegrees, marginDegrees, smoothDegrees, span, slack, endTrim } = LIMITS.corner;
  const own = localTurns(drawn, span);
  const ref = localTurns(expected, span);
  const pairs = align(sizeless(drawn), sizeless(expected));
  const sharpest = (turns: number[], others: number[], side: 0 | 1, points: Point[]) => {
    let best: Corner | null = null;
    for (let k = endTrim; k < turns.length - endTrim; k++) {
      const other = Math.max(...nearby(partners(pairs, side, k), others.length, slack).map((o) => others[o]!));
      const [drawnTurn, referenceTurn] = side === 0 ? [turns[k]!, other] : [other, turns[k]!];
      const excess = turns[k]! - other;
      if (turns[k]! >= minDegrees && excess >= marginDegrees && other <= smoothDegrees && (!best || excess > Math.abs(best.drawn - best.reference)))
        best = { at: points[k]!, along: k / (turns.length - 1), drawn: drawnTurn, reference: referenceTurn };
    }
    return best;
  };
  const angular = sharpest(own, ref, 0, drawn);
  const rounded = sharpest(ref, own, 1, expected);
  const excess = (corner: Corner | null) => (corner ? Math.abs(corner.drawn - corner.reference) : 0);
  return excess(angular) >= excess(rounded) ? { angular, rounded: null } : { angular: null, rounded };
}

// How long a stroke is after its one sharp corner, as a multiple of its length before; null without exactly one corner.
function legRatio(points: Point[]): number | null {
  const { minDegrees, span, slack, endTrim } = LIMITS.corner;
  const turns = localTurns(resample(points, DETAIL_COUNT), span);
  const sharp = turns.flatMap((turn, k) => (turn >= minDegrees && k >= endTrim && k < turns.length - endTrim ? [k] : []));
  if (sharp.length === 0 || sharp.at(-1)! - sharp[0]! > slack) return null;
  const corner = sharp.reduce((best, k) => (turns[k]! > turns[best]! ? k : best));
  return (turns.length - 1 - corner) / corner;
}

// Both strokes' leg ratios, unless the guide's shorter side is only a hook, as at the end of オ, whose length varies freely.
function legs(drawn: Point[], expected: Point[]): Measurement["legs"] {
  const own = legRatio(drawn);
  const reference = legRatio(expected);
  if (own === null || reference === null) return null;
  const shorterShare = Math.min(reference, 1) / (1 + reference);
  return shorterShare < LIMITS.legs.minShare ? null : { drawn: own, reference };
}

// Where this stroke starts next to the previous one, compared with the guide, along the kana's start line.
function startLine({ startAxis: axis, accepted, drawn }: StrokeInput, placed: Point[][], size: number): StartLine | null {
  const previous = accepted.at(-1)?.[0];
  if (!axis || !previous) return null;
  const guideOffset = placed[accepted.length]![0]![axis] - placed[accepted.length - 1]![0]![axis];
  const target = previous[axis] + guideOffset;
  return { axis, off: Math.abs(drawn[0]![axis] - target) / size, to: { ...drawn[0]!, [axis]: target } };
}

// Where the guide folds back to nearly touch itself, and how close the drawing comes at the same spot, both as shares of `size`.
function join(drawnPoints: Point[], expectedPoints: Point[], size: number): Measurement["join"] {
  const drawn = resample(drawnPoints, DETAIL_COUNT);
  const expected = resample(expectedPoints, DETAIL_COUNT);
  const step = pathLength(expected) / (expected.length - 1);
  const separation = Math.ceil((LIMITS.join.foldBack * size) / step);
  let closest: { i: number; j: number; gap: number } | null = null;
  for (let i = 0; i < expected.length; i++)
    for (let j = i + separation; j < expected.length; j++) {
      const gap = distance(expected[i]!, expected[j]!);
      if (!closest || gap < closest.gap) closest = { i, j, gap };
    }
  if (!closest || closest.gap > LIMITS.join.guide * size) return null;
  const pairs = align(drawn, expected);
  const [first, second] = [closest.i, closest.j].map((k) => nearby(partners(pairs, 1, k), drawn.length, 2));
  const gap = first!
    .flatMap((a) => second!.map((b): [Point, Point] => [drawn[a]!, drawn[b]!]))
    .reduce((best, pair) => (distance(...pair) < distance(...best) ? pair : best));
  const [a, b] = [expected[closest.i]!, expected[closest.j]!];
  return { at: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }, gap, reference: closest.gap / size, drawn: distance(...gap) / size };
}

// Loops big enough to see: crossing back over a sharp point leaves a sliver that shouldn't count.
const loopsIn = (points: Point[], size: number) =>
  selfLoops(points)
    .filter(({ area }) => area >= (LIMITS.loopSize * size) ** 2)
    .map(({ at }) => at);

const endOf = (points: Point[], end: "start" | "end") => (end === "start" ? points[0]! : points.at(-1)!);

// Crossings away from either stroke's ends: a finger overshooting where two strokes meet end-on is a touch, not a cross.
function crossingsBetween(first: Point[], second: Point[], size: number): Point[] {
  const ends = [first[0]!, first.at(-1)!, second[0]!, second.at(-1)!];
  return crossings(first, second).filter((at) => ends.every((end) => distance(at, end) > LIMITS.crossing.nearEnd * size));
}

// Where this stroke comes closest to an earlier one, and a point just past it there: the move that would make them cross.
function towardCrossing(drawn: Point[], earlier: Point[], size: number): { from: Point; to: Point } {
  const [from, nearest] = drawn
    .map((p): [Point, Point] => [p, nearestOnPolyline(p, earlier)])
    .reduce((best, pair) => (distance(...pair) < distance(...best) ? pair : best));
  const gap = distance(from, nearest);
  if (gap === 0) return { from, to: nearest };
  const past = (gap + LIMITS.crossing.overshoot * size) / gap;
  return { from, to: { x: from.x + (nearest.x - from.x) * past, y: from.y + (nearest.y - from.y) * past } };
}

// How far along an evenly sampled stroke a point is nearest, from 0 at its start to 1 at its end.
const alongOf = (point: Point, line: Point[]) =>
  line.reduce((best, p, k) => (distance(point, p) < distance(point, line[best]!) ? k : best), 0) / (line.length - 1);

const pointAlong = (line: Point[], along: number) => line[Math.round(along * (line.length - 1))]!;

// Where this stroke and an earlier one meet end-on in the guide (either one's end on the other), with the gap in the
// guide and the drawing at each.
function touches(drawn: Point[], expected: Point[], accepted: Point[][], placed: Point[][], size: number): Touch[] {
  return placed.flatMap((reference, stroke) =>
    (["start", "end"] as const).flatMap((end) => {
      const found: Touch[] = [];
      const own = endOf(expected, end);
      const ownGuideGap = distance(own, nearestOnPolyline(own, reference)) / size;
      if (ownGuideGap <= LIMITS.join.guide) {
        const from = endOf(drawn, end);
        const to = nearestOnPolyline(from, accepted[stroke]!);
        const guideAlong = alongOf(own, reference);
        const along = { reference: guideAlong, drawn: alongOf(from, accepted[stroke]!), target: pointAlong(accepted[stroke]!, guideAlong) };
        found.push({ stroke, whose: "this", end, from, to, reference: ownGuideGap, drawn: distance(from, to) / size, along });
      }
      const theirs = endOf(reference, end);
      const theirGuideGap = distance(theirs, nearestOnPolyline(theirs, expected)) / size;
      if (theirGuideGap <= LIMITS.join.guide) {
        const to = endOf(accepted[stroke]!, end);
        const from = nearestOnPolyline(to, drawn);
        found.push({ stroke, whose: "earlier", end, from, to, reference: theirGuideGap, drawn: distance(from, to) / size, along: null });
      }
      return found;
    }),
  );
}

const touchMessage = ({ stroke, whose, end }: Touch) => {
  if (whose === "earlier") return `The ${end} of stroke ${stroke + 1} should touch this.`;
  return end === "start" ? `Start this touching stroke ${stroke + 1}.` : `Carry this on until it touches stroke ${stroke + 1}.`;
};

// A stroke turned to run the same way as its guide, so one drawn backwards doesn't skew the frame; direction is judged separately.
function alongGuide(points: Point[], reference: Point[]): Point[] {
  const [start, end, refStart, refEnd] = [points[0]!, points.at(-1)!, reference[0]!, reference.at(-1)!];
  const dot = (end.x - start.x) * (refEnd.x - refStart.x) + (end.y - start.y) * (refEnd.y - refStart.y);
  return dot < 0 ? [...points].reverse() : points;
}

// The learner's frame: fitted to the accepted strokes, and this one as if it were `target` when given, longer strokes counting more.
function frameFor(input: StrokeInput, references: Point[][], current?: { drawn: Point[]; target: number }): Frame {
  const pair = (points: Point[], reference: Point[]) => ({
    drawn: points,
    reference,
    weight: Math.max(pathLength(reference), LIMITS.minShapeLength),
  });
  const pairs = input.accepted.map((points, i) => pair(alongGuide(resample(points), references[i]!), references[i]!));
  if (current) pairs.push(pair(alongGuide(current.drawn, references[current.target]!), references[current.target]!));
  return fitFrame(pairs, LIMITS.scale);
}

// A short stroke that flicks round a sharp corner, as the ticks of な, む and ふ do, cut down to its longer side, with the
// tip of the side cut off; null otherwise.
function withoutFlick(reference: Point[]): { points: Point[]; tip: Point } | null {
  if (pathLength(reference) >= LIMITS.minDetailLength) return null;
  const points = resample(reference, DETAIL_COUNT);
  const turns = localTurns(points, LIMITS.corner.span);
  let corner = 1;
  for (let k = 2; k < points.length - 1; k++) if (turns[k]! > turns[corner]!) corner = k;
  if (turns[corner]! < LIMITS.flick.minDegrees) return null;
  const [body, flick] = [points.slice(0, corner + 1), points.slice(corner)];
  return pathLength(body) >= pathLength(flick) ? { points: resample(body), tip: points.at(-1)! } : { points: resample(flick), tip: points[0]! };
}

const fitScore = (m: Measurement) => [shapeFits(m) ? 0 : 1, m.heading?.gap ?? m.shapeGap ?? 0] as const;

// Judge against the guide, or against it without its end flick when that fits the drawing better: ticks often leave it off.
function measure(input: StrokeInput): Measurement {
  expectedStroke(input);
  const references = input.references.map((r) => resample(r));
  const index = input.accepted.length;
  const full = measureAgainst(input, references, "none");
  const flickless = withoutFlick(references[index]!);
  if (!flickless) return full;
  const trimmed = measureAgainst(input, references.map((r, i) => (i === index ? flickless.points : r)), "left off");
  const [a, b] = [fitScore(trimmed), fitScore(full)];
  if (a[0] < b[0] || (a[0] === b[0] && a[1] < b[1])) return { ...trimmed, flickTip: applyFrame(trimmed.frame, [flickless.tip])[0]! };
  return { ...full, flick: "matched" };
}

const straight = (points: Point[]) => distance(points[0]!, points.at(-1)!) >= LIMITS.straightness * pathLength(points);

// How a stroke is tilted overall: a straight one by its average, a curved one by whichever of its average and median is less.
function overallTilt(drawn: Point[], expected: Point[], average: number): number {
  if (straight(expected)) return average;
  const median = medianTilt(drawn, expected, align(sizeless(drawn), sizeless(expected)));
  return Math.abs(median) < Math.abs(average) ? median : average;
}

function measureAgainst(input: StrokeInput, references: Point[][], flick: Measurement["flick"]): Measurement {
  const index = input.accepted.length;
  const drawn = resample(input.drawn);
  const frame = frameFor(input, references, { drawn, target: index });
  const expected = applyFrame(frame, references[index]!);
  const size = UNITS * frame.scale;
  const original = pathLength(resample(input.references[index]!));
  const isDot = original < LIMITS.minShapeLength;
  const curvy = original >= LIMITS.minCurveLength;
  const heading = curvy ? headingGap(drawn, expected) : null;
  const [start, end] = [drawn[0]!, drawn.at(-1)!];
  const [refStart, refEnd] = [expected[0]!, expected.at(-1)!];
  const isStraight = straight(expected);
  const slantLimit = isStraight ? LIMITS.slantDegrees.straight : LIMITS.slantDegrees.curved;
  const slant = heading && original >= LIMITS.minDetailLength ? overallTilt(drawn, expected, heading.tilt) : null;
  return {
    frame,
    expected,
    isDot,
    isShort: original < LIMITS.minDetailLength,
    forwardEnds: distance(start, refStart) + distance(end, refEnd),
    reversedEnds: distance(start, refEnd) + distance(end, refStart),
    shapeGap: isDot ? null : shapeGap(heading ? rotate(drawn, -heading.tilt) : drawn, expected),
    heading,
    placement: distance(centroid(drawn), centroid(expected)) / size,
    lengthRatio: index === 0 || isDot ? null : pathLength(drawn) / pathLength(expected),
    slant,
    slantLimit,
    isStraight,
    endCurls:
      slant !== null &&
      Math.abs(slant) <= slantLimit &&
      Math.abs(heading!.tilt) > slantLimit &&
      endHeadingGap(drawn, expected, LIMITS.endCurl.share) > LIMITS.endCurl.degrees,
    loops: isDot ? null : { drawn: loopsIn(drawn, size), reference: loopsIn(expected, size) },
    reach: isDot ? null : reach(drawn, expected),
    corners: original >= LIMITS.minDetailLength ? corners(input.drawn, expected) : null,
    join: isDot ? null : join(input.drawn, expected, size),
    touches: touches(
      drawn,
      expected,
      input.accepted.map((points) => resample(points)),
      input.accepted.map((_, stroke) => applyFrame(frame, references[stroke]!)),
      size,
    ),
    crossings: input.accepted.map((points, stroke) => {
      const reference = crossingsBetween(expected, applyFrame(frame, references[stroke]!), size);
      return {
        stroke,
        drawn: crossingsBetween(drawn, resample(points), size),
        reference,
        midway: reference.some((at) => Math.abs(alongOf(at, expected) - 0.5) <= 0.5 - LIMITS.crossing.midway),
        toward: towardCrossing(drawn, resample(points), size),
      };
    }),
    flick,
    flickTip: null,
    legs: original >= LIMITS.minDetailLength ? legs(input.drawn, expected) : null,
    start: startLine(input, references.map((r) => applyFrame(frame, r)), size),
  };
}

const isReversed = (m: Measurement) => m.reversedEnds < m.forwardEnds * LIMITS.reversedRatio;

const loopMismatch = ({ loops }: Measurement) => loops !== null && loops.drawn.length > 0 !== loops.reference.length > 0;

const slanted = ({ slant, slantLimit }: Measurement) => slant !== null && Math.abs(slant) > slantLimit;

// A straight stroke pointing a clearly different way, like the second of ハ drawn nearly flat.
const tippedOver = ({ slant, isStraight }: Measurement) =>
  isStraight && slant !== null && Math.abs(slant) > LIMITS.slantDegrees.reject;

const missedCrossing = (m: Measurement) => m.crossings.find((c) => c.midway && c.drawn.length === 0);

const stopsShort = ({ reach }: Measurement) => reach !== null && reach.reference < LIMITS.reach;

const runsOn = ({ reach }: Measurement) => reach !== null && reach.drawn < LIMITS.reach;

const gaps = (m: Measurement) =>
  m.touches.filter((t) => t.drawn > LIMITS.join.drawn && m.crossings[t.stroke]!.drawn.length === 0);

// How far off a join may be: less at an earlier stroke's very tip, where it changes the character's shape the most.
const joinLimit = (along: number) =>
  Math.min(along, 1 - along) <= LIMITS.join.tip ? LIMITS.join.along.atTip : LIMITS.join.along.inside;

const joinsElsewhere = (m: Measurement) =>
  m.touches.filter((t) => t.along && !gaps(m).includes(t) && Math.abs(t.along.drawn - t.along.reference) > joinLimit(t.along.drawn));

// Whether this stroke meets the earlier ones everywhere the guide has them meet, so moving it would only pull them apart.
const joinsWell = (m: Measurement) => m.touches.length > 0 && gaps(m).length === 0 && joinsElsewhere(m).length === 0;

const unevenLegs = ({ legs }: Measurement) =>
  legs !== null && Math.max(legs.drawn / legs.reference, legs.reference / legs.drawn) > LIMITS.legs.ratio;

const startsOffLine = ({ start }: Measurement) => start !== null && start.off > LIMITS.startLine;

// An end that should rest on an earlier stroke but lies well past it, cutting through, as when テ is drawn like チ.
const cutsThrough = (m: Measurement) =>
  m.touches.find(({ stroke, whose, drawn }) => {
    const crossing = m.crossings[stroke]!;
    return whose === "this" && drawn > LIMITS.join.cutThrough && crossing.drawn.length > 0 && crossing.reference.length === 0;
  });

const opensUp = (m: Measurement) => m.join !== null && m.join.drawn > LIMITS.join.drawn && !loopMismatch(m);

// Short strokes are only rejected for being too long, since ticks are often written tiny.
const wrongSize = ({ lengthRatio, isShort }: Measurement) =>
  lengthRatio !== null && (lengthRatio > LIMITS.length.reject.max || (!isShort && lengthRatio < LIMITS.length.reject.min));

const offLength = ({ lengthRatio, isShort }: Measurement) =>
  lengthRatio !== null && !isShort && (lengthRatio < LIMITS.length.min || lengthRatio > LIMITS.length.max);

// Placed and sized well enough to need no note, so a later stroke it also resembles can't be what was meant.
const closeFit = (m: Measurement) => m.placement <= LIMITS.placement.note && !offLength(m) && !wrongSize(m);

// Ticks that flick round a corner get more room: their two short sides are written in many proportions.
const shapeLimit = (m: Measurement) => (m.flick === "none" ? LIMITS.shapeGap : LIMITS.flickShapeGap);

const outlineFits = (m: Measurement) => m.shapeGap === null || m.shapeGap <= shapeLimit(m);

// The closer the outline, the further its headings may stray, so a plain bar passes for one the guide starts with a curl,
// as in も. A corner drawn round, or a curve drawn sharp, gets no leeway.
function headingLimit(m: Measurement): number {
  if (m.shapeGap === null || m.corners?.angular || m.corners?.rounded) return LIMITS.headingGapDegrees;
  return LIMITS.headingGapDegrees + LIMITS.headingLeewayDegrees * Math.max(LIMITS.shapeGap - m.shapeGap, 0);
}

const headingFits = (m: Measurement) => m.heading === null || m.heading.gap <= headingLimit(m);

const shapeFits = (m: Measurement) => outlineFits(m) && (headingFits(m) || m.isShort);

const spot = (at: Point): Mark => ({ kind: "spot", at });

const arrow = (from: Point, to: Point): Mark => ({ kind: "arrow", from, to });

function worstSpot(drawn: Point[], expected: Point[]): Point {
  const own = sizeless(drawn);
  const ref = sizeless(expected);
  const [i] = align(own, ref).reduce((worst, pair) =>
    distance(own[pair[0]]!, ref[pair[1]]!) > distance(own[worst[0]]!, ref[worst[1]]!) ? pair : worst,
  );
  return drawn[i]!;
}

const tiltNote = (degrees: number, drawn: Point[]): Note => ({
  message: `Tilt this a little ${degrees > 0 ? "anticlockwise" : "clockwise"} to match the guide.`,
  mark: { kind: "turn", at: centroid(drawn), degrees: -degrees },
  fix: { kind: "rotate", degrees: -degrees },
});

const crossNote = ({ stroke, toward: { from, to } }: Measurement["crossings"][number]): Note => ({
  message: `This should cross stroke ${stroke + 1}.`,
  mark: arrow(from, to),
  fix: { kind: "shift", by: { x: to.x - from.x, y: to.y - from.y } },
});

// Why a shape was rejected:a missing loop, a tilt if turning the stroke would fix it, or else its worst spot.
function shapeNote(m: Measurement, drawn: Point[]): Note {
  if (m.loops && loopMismatch(m) && m.loops.reference.length > 0)
    return { message: "This should loop round and cross itself here.", mark: spot(m.loops.reference[0]!) };
  const { tilt } = headingGap(drawn, m.expected);
  if (headingFits(m) && shapeGap(rotate(drawn, -tilt), m.expected) <= LIMITS.shapeGap / 2) return tiltNote(tilt, drawn);
  return { message: "The shape is off around the circle.", mark: spot(worstSpot(drawn, m.expected)) };
}

// Feedback that doesn't block the stroke: proportions, slant, loops, where it ends, and crossings.
function feedback(m: Measurement, drawn: Point[]): Note[] {
  const notes: Note[] = [];
  if (m.placement > LIMITS.placement.note && !joinsWell(m))
    notes.push({
      message: "It sits a little off; nudge it the way the arrow points.",
      mark: arrow(centroid(drawn), centroid(m.expected)),
      fix: { kind: "shift", by: { x: centroid(m.expected).x - centroid(drawn).x, y: centroid(m.expected).y - centroid(drawn).y } },
    });
  if (m.lengthRatio !== null && offLength(m)) {
    const fix = { kind: "scale" as const, factor: 1 / m.lengthRatio };
    notes.push({
      message: m.lengthRatio < LIMITS.length.min ? "A bit short next to the rest." : "A bit long next to the rest.",
      mark: arrow(drawn.at(-1)!, applyFix(drawn, fix).at(-1)!),
      fix,
    });
  }
  if (m.legs && unevenLegs(m))
    notes.push({
      message: `The part after the corner is too ${m.legs.drawn > m.legs.reference ? "long" : "short"} next to the part before it.`,
      mark: spot(drawn.at(-1)!),
    });
  if (m.start && startsOffLine(m))
    notes.push({
      message: `Line up the start with the start of stroke ${m.crossings.length}: ${m.start.axis === "x" ? "one straight above the other" : "both at the same height"}.`,
      mark: arrow(drawn[0]!, m.start.to),
    });
  if (m.slant !== null && slanted(m)) notes.push(tiltNote(m.slant, drawn));
  if (m.endCurls) notes.push({ message: "The end curls too far here; ease it off.", mark: spot(drawn.at(-1)!) });
  if (m.loops && loopMismatch(m))
    notes.push(
      m.loops.reference.length > 0
        ? { message: "This should loop round and cross itself here.", mark: spot(m.loops.reference[0]!) }
        : { message: "This shouldn't loop here.", mark: spot(m.loops.drawn[0]!) },
    );
  if (m.reach && stopsShort(m))
    notes.push({
      message: "This stops short; carry it on to the end of the guide.",
      mark: arrow(drawn.at(-1)!, m.expected.at(-1)!),
    });
  if (m.reach && runsOn(m))
    notes.push({
      message: "This runs on past where the guide stops.",
      mark: arrow(drawn.at(-1)!, drawn[Math.floor(m.reach.drawn * (drawn.length - 1))]!),
    });
  if (m.corners?.angular && !(m.reach && runsOn(m) && m.corners.angular.along >= m.reach.drawn - LIMITS.corner.tailOverlap))
    notes.push({ message: "Round this off; the guide curves smoothly here.", mark: spot(m.corners.angular.at) });
  if (m.corners?.rounded && !(m.reach && stopsShort(m) && m.corners.rounded.along >= m.reach.reference - LIMITS.corner.tailOverlap))
    notes.push({ message: "Turn a sharper corner here.", mark: spot(m.corners.rounded.at) });
  if (m.join && opensUp(m))
    notes.push({ message: "Close this up; the stroke should meet itself here.", mark: arrow(...m.join.gap) });
  if (m.isShort && !headingFits(m))
    notes.push({ message: "Curve this the way the guide does around the circle.", mark: spot(worstSpot(drawn, m.expected)) });
  if (m.flickTip) notes.push({ message: "Add the little hook here, as the guide does.", mark: spot(m.flickTip) });
  for (const t of gaps(m))
    notes.push({
      message: touchMessage(t),
      mark: arrow(t.from, t.to),
      fix: { kind: "shift", by: { x: t.to.x - t.from.x, y: t.to.y - t.from.y } },
    });
  for (const t of joinsElsewhere(m))
    notes.push({
      message: `${t.end === "start" ? "Start" : "End"} this where the arrow points on stroke ${t.stroke + 1}, not ${t.along!.drawn < t.along!.reference ? "nearer its start" : "further along"}.`,
      mark: arrow(t.from, t.along!.target),
      fix: { kind: "shift", by: { x: t.along!.target.x - t.from.x, y: t.along!.target.y - t.from.y } },
    });
  for (const c of m.crossings) {
    if (c.reference.length > 0 && c.drawn.length === 0) notes.push(crossNote(c));
    if (c.reference.length === 0 && c.drawn.length > 0)
      notes.push({ message: `This shouldn't cross stroke ${c.stroke + 1}.`, mark: spot(c.drawn[0]!) });
  }
  return notes;
}

function matchesLaterStroke(drawn: Point[], input: StrokeInput, references: Point[][]): number | null {
  const offset = references.slice(input.accepted.length + 1).findIndex((later, offset) => {
    const frame = frameFor(input, references, { drawn, target: input.accepted.length + 1 + offset });
    const placed = applyFrame(frame, later);
    return (
      shapeGap(drawn, placed) <= LIMITS.shapeGap &&
      (pathLength(later) < LIMITS.minCurveLength || headingGap(drawn, placed).gap <= LIMITS.headingGapDegrees) &&
      distance(centroid(drawn), centroid(placed)) / (UNITS * frame.scale) <= LIMITS.placement.note
    );
  });
  return offset < 0 ? null : input.accepted.length + 1 + offset;
}

// Where the next stroke starts relative to what the learner has written so far, or on the guide before they've written anything.
function nextStart(input: StrokeInput, references: Point[][]): Point {
  const next = references[input.accepted.length]!;
  return input.accepted.length === 0 ? next[0]! : applyFrame(frameFor(input, references), next)[0]!;
}

function judge(input: StrokeInput): Judgement {
  const m = measure(input);
  const drawn = resample(input.drawn);
  const notes = feedback(m, drawn);
  if (isReversed(m))
    return {
      ok: false,
      reason: "direction",
      notes: [{ message: "Right stroke, wrong direction. Start from the circle.", mark: spot(m.expected[0]!) }],
    };
  const fits = shapeFits(m) && !tippedOver(m) && m.placement <= LIMITS.placement.reject && !wrongSize(m);
  const references = input.references.map((r) => resample(r));
  const later = fits && closeFit(m) ? null : matchesLaterStroke(drawn, input, references);
  if (later !== null)
    return {
      ok: false,
      reason: "order",
      notes: [
        {
          message: `That's stroke ${later + 1}. Draw stroke ${input.accepted.length + 1} first; it starts at the circle.`,
          mark: spot(nextStart(input, references)),
        },
      ],
    };
  if (!shapeFits(m))
    return {
      ok: false,
      reason: "shape",
      notes: [shapeNote(m, drawn)],
    };
  if (tippedOver(m)) return { ok: false, reason: "shape", notes: [tiltNote(m.slant!, drawn)] };
  if (m.placement > LIMITS.placement.reject)
    return {
      ok: false,
      reason: "position",
      notes: [
        {
          message: "Right shape, but it belongs where the arrow points.",
          mark: arrow(centroid(drawn), centroid(m.expected)),
          fix: { kind: "shift", by: { x: centroid(m.expected).x - centroid(drawn).x, y: centroid(m.expected).y - centroid(drawn).y } },
        },
      ],
    };
  if (wrongSize(m))
    return {
      ok: false,
      reason: "shape",
      notes: [
        {
          message: m.lengthRatio! > 1 ? "Much too long next to the rest." : "Much too short next to the rest.",
          mark: spot(m.expected.at(-1)!),
        },
      ],
    };
  const through = cutsThrough(m);
  if (through)
    return {
      ok: false,
      reason: "position",
      notes: [
        {
          message: `${through.end === "start" ? "Start" : "End"} this on stroke ${through.stroke + 1}; it shouldn't cut through it.`,
          mark: arrow(through.from, through.along!.target),
        },
      ],
    };
  const missed = missedCrossing(m);
  if (missed) return { ok: false, reason: "position", notes: [crossNote(missed)] };
  return { ok: true, notes };
}

const fixed = (n: number | null, digits = 2) => (n === null ? "skipped" : n.toFixed(digits));

function checks(m: Measurement): Check[] {
  const crossingRows = m.crossings.map((c) => ({
    label: `Crosses ${c.stroke + 1}`,
    value: `${c.drawn.length > 0 ? "yes" : "no"} (guide: ${c.reference.length > 0 ? "yes" : "no"})`,
    limit: "same",
    passed: c.drawn.length > 0 === c.reference.length > 0,
    about: `Whether this stroke crosses stroke ${c.stroke + 1}, compared with the guide. Crossings within ${LIMITS.crossing.nearEnd} of your character's size of either stroke's end count as touching. Missing one rejects the stroke when the guide crosses around its middle; otherwise it's feedback only.`,
  }));
  return [
    {
      label: "Frame scale",
      value: fixed(m.frame.scale),
      limit: `${LIMITS.scale.min}–${LIMITS.scale.max}`,
      passed: true,
      about: "How big your character is next to the guide, fitted from your accepted strokes (or this one, if it's the first).",
    },
    {
      label: "Direction",
      value: `${m.forwardEnds.toFixed(0)} vs ${m.reversedEnds.toFixed(0)}`,
      limit: `reversed ≥ ${LIMITS.reversedRatio}× forward`,
      passed: !isReversed(m),
      about: "Distance between your endpoints and the guide's, matched forwards vs backwards. Rejects when backwards fits much better.",
    },
    {
      label: "Shape gap",
      value: fixed(m.shapeGap),
      limit: `≤ ${shapeLimit(m)}`,
      passed: outlineFits(m),
      about:
        "Average gap between matching parts once both strokes are centred, resized to the same size, and your " +
        `stroke's overall tilt is taken out. Ticks with a flick get up to ${LIMITS.flickShapeGap}. Skipped for dots.`,
    },
    {
      label: "Heading gap",
      value: m.heading === null ? "skipped" : `${m.heading.gap.toFixed(0)}°`,
      limit: `≤ ${headingLimit(m).toFixed(0)}°`,
      passed: headingFits(m),
      about:
        "Average difference in which way the two strokes head at matching points along their length, after taking " +
        `out your stroke's overall tilt (that's Slant). The limit starts at ${LIMITS.headingGapDegrees}° and rises as the shape gap shrinks, if the corners match. This is what ` +
        `tells ね from れ or る from ろ. Skipped for strokes under ${LIMITS.minCurveLength} units, where it's noise, ` +
        `and only a note under ${LIMITS.minDetailLength}, like the ticks of か and な.`,
    },
    {
      label: "End flick",
      value: m.flick,
      limit: "optional",
      passed: true,
      about: `Short strokes whose guide flicks round a sharp corner (the ticks of な, む and ふ) are also judged on their longer side alone, and whichever fits better counts. Only for strokes under ${LIMITS.minDetailLength} units.`,
    },
    {
      label: "Placement",
      value: fixed(m.placement),
      limit: `note > ${LIMITS.placement.note}, reject > ${LIMITS.placement.reject}`,
      passed: m.placement <= LIMITS.placement.note,
      about: "Distance from where this stroke belongs in your frame, as a share of your character's size.",
    },
    {
      label: "Length",
      value: fixed(m.lengthRatio),
      limit: `note outside ${LIMITS.length.min}–${LIMITS.length.max}×, reject outside ${LIMITS.length.reject.min}–${LIMITS.length.reject.max}×`,
      passed: !offLength(m) && !wrongSize(m),
      about: `Length compared with the guide at your character's size. A note outside the first range, a rejection outside the second, which usually means a different stroke was drawn; skipped for the first stroke and dots. Strokes under ${LIMITS.minDetailLength} units are only rejected for being too long.`,
    },
    {
      label: "Around the corner",
      value: m.legs ? `${m.legs.drawn.toFixed(2)} (guide ${m.legs.reference.toFixed(2)})` : "skipped",
      limit: `within ${LIMITS.legs.ratio}×`,
      passed: !unevenLegs(m),
      about:
        "For a stroke with one sharp corner, like the first of マ: the length after it as a multiple of the length before. " +
        "Feedback only; skipped when the guide's shorter side is just a hook.",
    },
    {
      label: "Start line",
      value: m.start ? `${m.start.off.toFixed(2)} off in ${m.start.axis}` : "skipped",
      limit: `≤ ${LIMITS.startLine}`,
      passed: !startsOffLine(m),
      about:
        "For シ and ン, whose strokes start one above the other, and ツ and ソ, whose strokes start at the same height: how far " +
        "off that line yours starts, as a share of your character's size. Feedback only.",
    },
    {
      label: "Slant",
      value: m.slant === null ? "skipped" : `${m.slant.toFixed(0)}°`,
      limit: `± ${m.slantLimit}°`,
      passed: !slanted(m),
      about: `How much your stroke is tilted against the guide overall (positive is clockwise), up to 45°. The limit is lower for straight strokes, where a tilt shows more, and past ${LIMITS.slantDegrees.reject}° rejects them. For curved strokes one long hook doesn't count as a tilt. Skipped for strokes under ${LIMITS.minDetailLength} units.`,
    },
    {
      label: "Loops",
      value: m.loops ? `${m.loops.drawn.length > 0 ? "yes" : "no"} (guide: ${m.loops.reference.length > 0 ? "yes" : "no"})` : "skipped",
      limit: "same",
      passed: !loopMismatch(m),
      about: `Whether the stroke crosses itself, as the loops in ね, る and ぬ do. Loops smaller than ${LIMITS.loopSize} of your character's size each way don't count. Feedback only; skipped for dots.`,
    },
    {
      label: "Reach",
      value: m.reach ? `${m.reach.reference.toFixed(2)} / ${m.reach.drawn.toFixed(2)}` : "skipped",
      limit: `both ≥ ${LIMITS.reach}`,
      passed: !stopsShort(m) && !runsOn(m),
      about:
        "Once matched up: how far along the guide your stroke's end gets, then how far along your stroke the guide's " +
        "end comes. Low first means it stops short; low second means it runs on. Feedback only; skipped for dots.",
    },
    {
      label: "Corners",
      value: m.corners
        ? [m.corners.angular && "sharper than the guide", m.corners.rounded && "rounder than the guide"].filter(Boolean).join(", ") ||
          "match"
        : "skipped",
      limit: `≥ ${LIMITS.corner.minDegrees}° and ${LIMITS.corner.marginDegrees}° past the other, which turns ≤ ${LIMITS.corner.smoothDegrees}°`,
      passed: !m.corners?.angular && !m.corners?.rounded,
      about:
        "Compares how sharply each stroke turns at matching points. Flags a corner where the guide curves smoothly, or a " +
        `smooth curve where the guide turns a corner. Feedback only; skipped for strokes under ${LIMITS.minDetailLength} units.`,
    },
    {
      label: "Join",
      value: m.join ? `${m.join.drawn.toFixed(2)} (guide ${m.join.reference.toFixed(2)})` : "skipped",
      limit: `≤ ${LIMITS.join.drawn}`,
      passed: !opensUp(m),
      about:
        "Where the guide folds back round to nearly touch itself (the top of の), how big the gap is in your stroke " +
        "at the same spot, as a share of your character's size. Feedback only; skipped when the guide never comes close.",
    },
    ...m.touches.map((t) => ({
      label: `Touches ${t.stroke + 1}`,
      value:
        `${t.drawn.toFixed(2)} at ${t.whose === "this" ? "this" : "its"} ${t.end} (guide ${t.reference.toFixed(2)})` +
        (t.along ? `, ${t.along.drawn.toFixed(2)} along it (guide ${t.along.reference.toFixed(2)})` : ""),
      limit: `≤ ${LIMITS.join.drawn}, or crosses` + (t.along ? `; within ${joinLimit(t.along.drawn)} along` : ""),
      passed: !gaps(m).includes(t) && !joinsElsewhere(m).includes(t),
      about:
        (t.whose === "this"
          ? `In the guide this stroke's ${t.end} touches stroke ${t.stroke + 1}`
          : `In the guide the ${t.end} of stroke ${t.stroke + 1} touches this stroke`) +
        "; this is the gap in yours, as a share of your character's size" +
        (t.along ? `, and how far along stroke ${t.stroke + 1} they meet, 0 at its start and 1 at its end` : "") +
        `. Feedback only, unless this stroke's own end is over ${LIMITS.join.cutThrough} away and it cuts through, which rejects it.`,
    })),
    ...crossingRows,
  ];
}

const toShapeView = (points: Point[]) =>
  sizeless(points).map((p) => ({ x: p.x * SHAPE_VIEW_SCALE + MIDDLE, y: p.y * SHAPE_VIEW_SCALE + MIDDLE }));

export const structureGrader: Grader = {
  id: "structure",
  name: "Structure",
  about:
    "Fits your character's size and position from the strokes you've drawn, then compares each stroke's shape with " +
    "size removed. Rejects for order, direction, shape, a stroke far out of place, or a tilt, length or crossing that's " +
    "far off; smaller slips come back as notes.",
  judge,
  inspect(input) {
    const m = measure(input);
    const drawn = resample(input.drawn);
    const references = input.references.map((r) => applyFrame(m.frame, resample(r)));
    const own = toShapeView(drawn);
    const ref = toShapeView(m.expected);
    return {
      checks: checks(m),
      figures: [
        {
          caption: "Guide fitted to your frame",
          shapes: [
            ...references.map((points) => ({ kind: "line" as const, points, role: "other" as const })),
            ...input.accepted.map((points) => ({ kind: "line" as const, points, role: "accepted" as const })),
            { kind: "line", points: m.expected, role: "reference" },
            { kind: "line", points: drawn, role: "drawn" },
            { kind: "dot", at: m.expected[0]!, role: "reference" },
            { kind: "dot", at: drawn[0]!, role: "drawn" },
          ],
        },
        {
          caption: "Shape, size removed",
          shapes: [
            ...(m.isDot
              ? []
              : align(own, ref).map(([i, j]) => ({ kind: "line" as const, points: [own[i]!, ref[j]!], role: "pair" as const }))),
            { kind: "line", points: ref, role: "reference" },
            { kind: "line", points: own, role: "drawn" },
            { kind: "dot", at: ref[0]!, role: "reference" },
            { kind: "dot", at: own[0]!, role: "drawn" },
          ],
        },
      ],
    };
  },
};
