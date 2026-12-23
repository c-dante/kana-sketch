import { align, centered, centroid, distance, pathLength, resample, span, type Point } from "../geometry";
import { expectedStroke, type Check, type Grader, type Judgement, type StrokeInput } from "../grader";

export const TOLERANCE = {
  shapeGap: 9,
  endpointDistance: 24,
  positionOffset: 22,
  minDirectionLength: 4,
  minLengthCheck: 12,
  lengthRatio: { min: 0.6, max: 1.8 },
};

const UNITS = 109;
const MIDDLE = UNITS / 2;

type Measurement = {
  directionCosine: number | null;
  lengthRatio: number | null;
  shapeGap: number;
  startDistance: number;
  endDistance: number;
  centroidOffset: number;
};

type CheckName = keyof Measurement;

// Raw numbers comparing two resampled strokes; null means the reference is too short for that check.
function measure(drawn: Point[], reference: Point[]): Measurement {
  const refSpan = span(reference);
  const ownSpan = span(drawn);
  const refSpanLength = Math.hypot(refSpan.x, refSpan.y);
  const ownSpanLength = Math.hypot(ownSpan.x, ownSpan.y);
  const directionCosine =
    refSpanLength < TOLERANCE.minDirectionLength
      ? null
      : ownSpanLength === 0
        ? -1
        : (ownSpan.x * refSpan.x + ownSpan.y * refSpan.y) / (ownSpanLength * refSpanLength);

  const refLength = pathLength(reference);
  const own = centered(drawn);
  const ref = centered(reference);
  const pairs = align(own, ref);
  return {
    directionCosine,
    lengthRatio: refLength < TOLERANCE.minLengthCheck ? null : pathLength(drawn) / refLength,
    shapeGap: pairs.reduce((sum, [i, j]) => sum + distance(own[i]!, ref[j]!), 0) / pairs.length,
    startDistance: distance(own[0]!, ref[0]!),
    endDistance: distance(own.at(-1)!, ref.at(-1)!),
    centroidOffset: distance(centroid(drawn), centroid(reference)),
  };
}

function passes(m: Measurement): Record<CheckName, boolean> {
  return {
    directionCosine: m.directionCosine === null || m.directionCosine > 0,
    lengthRatio:
      m.lengthRatio === null || (m.lengthRatio >= TOLERANCE.lengthRatio.min && m.lengthRatio <= TOLERANCE.lengthRatio.max),
    shapeGap: m.shapeGap <= TOLERANCE.shapeGap,
    startDistance: m.startDistance <= TOLERANCE.endpointDistance,
    endDistance: m.endDistance <= TOLERANCE.endpointDistance,
    centroidOffset: m.centroidOffset <= TOLERANCE.positionOffset,
  };
}

const fits = (drawn: Point[], reference: Point[]) => Object.values(passes(measure(drawn, reference))).every(Boolean);

function shapeFits(drawn: Point[], reference: Point[]): boolean {
  const { centroidOffset, ...shape } = passes(measure(drawn, reference));
  return Object.values(shape).every(Boolean);
}

// The drawn point that strays furthest from its matching reference point once both strokes are centred.
function worstSpot(drawn: Point[], reference: Point[]): Point {
  const own = centered(drawn);
  const ref = centered(reference);
  const [i] = align(own, ref).reduce((worst, pair) =>
    distance(own[pair[0]]!, ref[pair[1]]!) > distance(own[worst[0]]!, ref[worst[1]]!) ? pair : worst,
  );
  return drawn[i]!;
}

function judge(input: StrokeInput): Judgement {
  const sampled = resample(input.drawn);
  const target = resample(expectedStroke(input));
  if (fits(sampled, target)) return { ok: true, notes: [] };
  if (fits([...sampled].reverse(), target))
    return {
      ok: false,
      reason: "direction",
      notes: [{ message: "Right shape, wrong direction. Start from the circle.", mark: { kind: "spot", at: target[0]! } }],
    };
  const next = input.accepted.length;
  const later = input.references.slice(next + 1).findIndex((stroke) => fits(sampled, resample(stroke)));
  if (later >= 0)
    return {
      ok: false,
      reason: "order",
      notes: [
        {
          message: `That's stroke ${next + later + 2}. Draw stroke ${next + 1} first; it starts at the circle.`,
          mark: { kind: "spot", at: target[0]! },
        },
      ],
    };
  if (shapeFits(sampled, target))
    return {
      ok: false,
      reason: "position",
      notes: [
        {
          message: "Right shape, but it belongs where the arrow points.",
          mark: { kind: "arrow", from: centroid(sampled), to: centroid(target) },
          fix: { kind: "shift", by: { x: centroid(target).x - centroid(sampled).x, y: centroid(target).y - centroid(sampled).y } },
        },
      ],
    };
  return {
    ok: false,
    reason: "shape",
    notes: [{ message: "The shape is off around the circle. Try again.", mark: { kind: "spot", at: worstSpot(sampled, target) } }],
  };
}

const fixed = (n: number | null, digits = 1) => (n === null ? "skipped" : n.toFixed(digits));

const CHECKS: { name: CheckName; label: string; limit: string; digits: number; about: string }[] = [
  {
    name: "directionCosine",
    label: "Direction",
    limit: "> 0",
    digits: 2,
    about: "Cosine between your start→end arrow and the reference's. 1 = same way, −1 = backwards.",
  },
  {
    name: "lengthRatio",
    label: "Length",
    limit: `${TOLERANCE.lengthRatio.min}–${TOLERANCE.lengthRatio.max}×`,
    digits: 2,
    about: `Your stroke's length divided by the reference's. Skipped for strokes shorter than ${TOLERANCE.minLengthCheck} units.`,
  },
  {
    name: "shapeGap",
    label: "Shape gap",
    limit: `≤ ${TOLERANCE.shapeGap}`,
    digits: 1,
    about:
      "Average length of the grey lines in the centred view. Each line joins matching parts of the two strokes, " +
      "so a section drawn narrower or wider than the reference doesn't throw off everything after it.",
  },
  {
    name: "startDistance",
    label: "Start gap",
    limit: `≤ ${TOLERANCE.endpointDistance}`,
    digits: 1,
    about: "Distance between the two start points in the centred view.",
  },
  {
    name: "endDistance",
    label: "End gap",
    limit: `≤ ${TOLERANCE.endpointDistance}`,
    digits: 1,
    about: "Distance between the two end points in the centred view.",
  },
  {
    name: "centroidOffset",
    label: "Position",
    limit: `≤ ${TOLERANCE.positionOffset}`,
    digits: 1,
    about: "Distance between the two strokes' centres on the grid.",
  },
];

const toMiddle = (points: Point[]) => centered(points).map((p) => ({ x: p.x + MIDDLE, y: p.y + MIDDLE }));

export const alignmentGrader: Grader = {
  id: "alignment",
  name: "Alignment",
  about:
    "Compares each stroke's shape to the reference with both centred, pairing matching parts so uneven speed " +
    "doesn't matter. Position, length and endpoints are measured on the reference's own grid.",
  judge,
  inspect(input) {
    const drawn = resample(input.drawn);
    const target = resample(expectedStroke(input));
    const m = measure(drawn, target);
    const passed = passes(m);
    const own = toMiddle(drawn);
    const ref = toMiddle(target);
    const checks: Check[] = CHECKS.map((c) => ({
      label: c.label,
      value: fixed(m[c.name], c.digits),
      limit: c.limit,
      passed: passed[c.name],
      about: c.about,
    }));
    return {
      checks,
      figures: [
        {
          caption: "Shape, centred",
          shapes: [
            ...align(own, ref).map(([i, j]) => ({ kind: "line" as const, points: [own[i]!, ref[j]!], role: "pair" as const })),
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
