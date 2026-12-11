import {
  align,
  applyFrame,
  centered,
  centroid,
  crossings,
  distance,
  fitFrame,
  headingGap,
  pathLength,
  resample,
  rotate,
  totalTurning,
  type Frame,
  type Point,
} from "../geometry";
import { expectedStroke, type Check, type Grader, type Judgement, type Mark, type Note, type StrokeInput } from "../grader";

export const LIMITS = {
  scale: { min: 0.35, max: 2.2 },
  shapeGap: 0.45,
  headingGapDegrees: 18,
  placement: { note: 0.12, reject: 0.3 },
  length: { min: 0.6, max: 1.6 },
  slantDegrees: 25,
  curlDegrees: 90,
  loopDegrees: 180,
  minCurveLength: 25,
  curlTrim: 0.1,
  minShapeLength: 12,
  reversedRatio: 0.6,
};

const UNITS = 109;
const MIDDLE = UNITS / 2;
const SHAPE_VIEW_SCALE = 25;

type Measurement = {
  frame: Frame;
  expected: Point[];
  isDot: boolean;
  forwardEnds: number;
  reversedEnds: number;
  shapeGap: number | null;
  heading: { gap: number; tilt: number } | null;
  placement: number;
  lengthRatio: number | null;
  slant: number | null;
  turning: { drawn: number; reference: number } | null;
  crossings: { stroke: number; drawn: Point[]; reference: Point[] }[];
};

// Centre a stroke and divide out its size, so only its shape is left.
function sizeless(points: Point[]): Point[] {
  const own = centered(points);
  const radius = Math.sqrt(own.reduce((sum, p) => sum + p.x ** 2 + p.y ** 2, 0) / own.length);
  return radius === 0 ? own : own.map((p) => ({ x: p.x / radius, y: p.y / radius }));
}

function shapeGap(drawn: Point[], reference: Point[]): number {
  const own = sizeless(drawn);
  const ref = sizeless(reference);
  const pairs = align(own, ref);
  return pairs.reduce((sum, [i, j]) => sum + distance(own[i]!, ref[j]!), 0) / pairs.length;
}

// Turning without the first and last bits of the stroke, where small flicks and hooks would swamp it.
function curl(points: Point[]): number {
  const trim = Math.round(points.length * LIMITS.curlTrim);
  return totalTurning(points.slice(trim, points.length - trim));
}

// The learner's frame: fitted to the strokes already accepted, or, before any, to this stroke as if it were `target`.
function frameFor(drawn: Point[], input: StrokeInput, references: Point[][], target: number): Frame {
  const pairs = input.accepted.length
    ? input.accepted.map((points, i) => ({ drawn: resample(points), reference: references[i]! }))
    : [{ drawn, reference: references[target]! }];
  return fitFrame(pairs, LIMITS.scale);
}

function measure(input: StrokeInput): Measurement {
  const index = input.accepted.length;
  expectedStroke(input);
  const drawn = resample(input.drawn);
  const references = input.references.map((r) => resample(r));
  const frame = frameFor(drawn, input, references, index);
  const expected = applyFrame(frame, references[index]!);
  const size = UNITS * frame.scale;
  const isDot = pathLength(references[index]!) < LIMITS.minShapeLength;
  const curvy = pathLength(references[index]!) >= LIMITS.minCurveLength;
  const heading = curvy ? headingGap(drawn, expected) : null;
  const [start, end] = [drawn[0]!, drawn.at(-1)!];
  const [refStart, refEnd] = [expected[0]!, expected.at(-1)!];
  return {
    frame,
    expected,
    isDot,
    forwardEnds: distance(start, refStart) + distance(end, refEnd),
    reversedEnds: distance(start, refEnd) + distance(end, refStart),
    shapeGap: isDot ? null : shapeGap(heading ? rotate(drawn, -heading.tilt) : drawn, expected),
    heading,
    placement: distance(centroid(drawn), centroid(expected)) / size,
    lengthRatio: index === 0 || isDot ? null : pathLength(drawn) / pathLength(expected),
    slant: heading && Math.abs(heading.tilt),
    turning: curvy ? { drawn: curl(drawn), reference: curl(expected) } : null,
    crossings: input.accepted.map((points, stroke) => ({
      stroke,
      drawn: crossings(drawn, resample(points)),
      reference: crossings(expected, applyFrame(frame, references[stroke]!)),
    })),
  };
}

const isReversed = (m: Measurement) => m.reversedEnds < m.forwardEnds * LIMITS.reversedRatio;

// Curl only matters when one of the strokes loops; elsewhere, how corners get rounded swamps it.
const curlMismatch = ({ turning }: Measurement) =>
  turning !== null &&
  Math.max(Math.abs(turning.drawn), Math.abs(turning.reference)) >= LIMITS.loopDegrees &&
  Math.abs(turning.drawn - turning.reference) > LIMITS.curlDegrees;

const outlineFits = (m: Measurement) => m.shapeGap === null || m.shapeGap <= LIMITS.shapeGap;

const headingFits = (m: Measurement) => m.heading === null || m.heading.gap <= LIMITS.headingGapDegrees;

const shapeFits = (m: Measurement) => outlineFits(m) && headingFits(m);

const around = (points: Point[]): Mark => {
  const at = centroid(points);
  const radius = Math.max(...points.map((p) => distance(p, at)));
  return { at, radius: Math.min(Math.max(radius, 8), 40) };
};

const tail = (points: Point[]): Mark => around(points.slice(Math.floor(points.length * 0.6)));

function worstSpot(drawn: Point[], expected: Point[]): Point {
  const own = sizeless(drawn);
  const ref = sizeless(expected);
  const [i] = align(own, ref).reduce((worst, pair) =>
    distance(own[pair[0]]!, ref[pair[1]]!) > distance(own[worst[0]]!, ref[worst[1]]!) ? pair : worst,
  );
  return drawn[i]!;
}

// Feedback that doesn't block the stroke: proportions, slant, curl and crossings.
function feedback(m: Measurement, drawn: Point[]): Note[] {
  const notes: Note[] = [];
  if (m.placement > LIMITS.placement.note)
    notes.push({ message: "It sits a little off; it belongs in the circle.", mark: around(m.expected) });
  if (m.lengthRatio !== null && m.lengthRatio < LIMITS.length.min)
    notes.push({ message: "A bit short next to the rest.", mark: around(drawn) });
  if (m.lengthRatio !== null && m.lengthRatio > LIMITS.length.max)
    notes.push({ message: "A bit long next to the rest.", mark: around(drawn) });
  if (m.slant !== null && m.slant > LIMITS.slantDegrees)
    notes.push({ message: "Match the guide's slant.", mark: around(drawn) });
  if (m.turning && curlMismatch(m))
    notes.push({
      message:
        Math.abs(m.turning.drawn) < Math.abs(m.turning.reference)
          ? "This should curl round further."
          : "This curls more than it should.",
      mark: tail(drawn),
    });
  for (const c of m.crossings) {
    if (c.reference.length > 0 && c.drawn.length === 0)
      notes.push({ message: `This should cross stroke ${c.stroke + 1}.`, mark: { at: c.reference[0]!, radius: 7 } });
    if (c.reference.length === 0 && c.drawn.length > 0)
      notes.push({ message: `This shouldn't cross stroke ${c.stroke + 1}.`, mark: { at: c.drawn[0]!, radius: 7 } });
  }
  return notes;
}

function judge(input: StrokeInput): Judgement {
  const m = measure(input);
  const drawn = resample(input.drawn);
  const notes = feedback(m, drawn);
  if (isReversed(m))
    return {
      ok: false,
      reason: "direction",
      notes: [{ message: "Right stroke, wrong direction. Start from the circle.", mark: { at: m.expected[0]!, radius: 6 } }],
    };
  const fits = shapeFits(m) && m.placement <= LIMITS.placement.reject;
  if (!fits) {
    const references = input.references.map((r) => resample(r));
    const matchesLater = references.slice(input.accepted.length + 1).some((later, offset) => {
      const frame = frameFor(drawn, input, references, input.accepted.length + 1 + offset);
      const placed = applyFrame(frame, later);
      return (
        shapeGap(drawn, placed) <= LIMITS.shapeGap &&
        (pathLength(later) < LIMITS.minCurveLength || headingGap(drawn, placed).gap <= LIMITS.headingGapDegrees) &&
        distance(centroid(drawn), centroid(placed)) / (UNITS * frame.scale) <= LIMITS.placement.note
      );
    });
    if (matchesLater)
      return {
        ok: false,
        reason: "order",
        notes: [{ message: "That's a later stroke. The next one goes in the circle.", mark: around(m.expected) }],
      };
  }
  if (!shapeFits(m))
    return {
      ok: false,
      reason: "shape",
      notes: [{ message: "The shape is off around the circle.", mark: { at: worstSpot(drawn, m.expected), radius: 8 } }, ...notes],
    };
  if (m.placement > LIMITS.placement.reject)
    return {
      ok: false,
      reason: "position",
      notes: [{ message: "Right shape, but it belongs in the circle.", mark: around(m.expected) }],
    };
  return { ok: true, notes };
}

const fixed = (n: number | null, digits = 2) => (n === null ? "skipped" : n.toFixed(digits));

function checks(m: Measurement): Check[] {
  const crossingRows = m.crossings.map((c) => ({
    label: `Crosses ${c.stroke + 1}`,
    value: `${c.drawn.length > 0 ? "yes" : "no"} (guide: ${c.reference.length > 0 ? "yes" : "no"})`,
    limit: "same",
    passed: c.drawn.length > 0 === c.reference.length > 0,
    about: `Whether this stroke crosses stroke ${c.stroke + 1}, compared with the guide. Feedback only.`,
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
      limit: `≤ ${LIMITS.shapeGap}`,
      passed: outlineFits(m),
      about:
        "Average gap between matching parts once both strokes are centred, resized to the same size, and your " +
        "stroke's overall tilt is taken out. Skipped for dots.",
    },
    {
      label: "Heading gap",
      value: m.heading === null ? "skipped" : `${m.heading.gap.toFixed(0)}°`,
      limit: `≤ ${LIMITS.headingGapDegrees}°`,
      passed: headingFits(m),
      about:
        "Average difference in which way the two strokes head at matching points along their length, after taking " +
        "out your stroke's overall tilt (that's Slant). This is what " +
        `tells ね from れ or る from ろ. Skipped for strokes under ${LIMITS.minCurveLength} units, where it's noise.`,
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
      limit: `${LIMITS.length.min}–${LIMITS.length.max}×`,
      passed: m.lengthRatio === null || (m.lengthRatio >= LIMITS.length.min && m.lengthRatio <= LIMITS.length.max),
      about: "Length compared with the guide at your character's size. Feedback only; skipped for the first stroke and dots.",
    },
    {
      label: "Slant",
      value: m.slant === null ? "skipped" : `${m.slant.toFixed(0)}°`,
      limit: `≤ ${LIMITS.slantDegrees}°`,
      passed: m.slant === null || m.slant <= LIMITS.slantDegrees,
      about: `How much your stroke is tilted against the guide overall, up to 45°. Feedback only; skipped for strokes under ${LIMITS.minCurveLength} units.`,
    },
    {
      label: "Curl",
      value: m.turning ? `${m.turning.drawn.toFixed(0)}° (guide ${m.turning.reference.toFixed(0)}°)` : "skipped",
      limit: `± ${LIMITS.curlDegrees}° when either ≥ ${LIMITS.loopDegrees}°`,
      passed: !curlMismatch(m),
      about:
        `Total turning along the stroke, leaving out its first and last ${LIMITS.curlTrim * 100}% where flicks and ` +
        `hooks are: a full loop is about 360°, and wobbles cancel out. Only compared when either stroke loops, and skipped for strokes under ` +
        `${LIMITS.minCurveLength} units. Feedback only.`,
    },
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
    "size removed. Rejects only for order, direction, shape or a stroke far out of place; slant, length, curl and " +
    "crossings come back as notes.",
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
