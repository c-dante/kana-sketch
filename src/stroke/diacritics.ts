import { applyFrame, centroid, crossings, distance, fitFrame, pathLength, resample, type Frame, type Point } from "./geometry";
import type { Check, Diacritics, Grader, Inspection, Judgement, Mark, Note, StrokeInput } from "./grader";

export const MARK_LIMITS = {
  scale: { min: 0.35, max: 2.2 },
  maxSize: 2,
  placement: { note: 0.12, reject: 0.25 },
  dash: { maxBend: 2 },
  circle: { minPathToSize: 2, maxGap: 0.6, minTurnDegrees: 270, minRoundness: 0.35 },
};

const UNITS = 109;

type MarkMeasurement = {
  frame: Frame;
  expected: Point[];
  size: number;
  guideSize: number;
  placement: number;
  dash: { bend: number; crossesOtherMark: boolean } | null;
  circle: { pathToSize: number; gap: number; turn: number; roundness: number } | null;
};

const extent = (points: Point[]) => {
  const xs = points.map((p) => p.x);
  const ys = points.map((p) => p.y);
  return { width: Math.max(...xs) - Math.min(...xs), height: Math.max(...ys) - Math.min(...ys) };
};

const sizeOf = (points: Point[], kind: Diacritics["kind"]) => {
  if (kind === "dakuten") return pathLength(points);
  const { width, height } = extent(points);
  return Math.max(width, height);
};

// Total signed turning along a polyline, in degrees: about ±360 for one lap of a circle.
function totalTurn(points: Point[]): number {
  let turn = 0;
  for (let k = 1; k < points.length - 1; k++) {
    const a = Math.atan2(points[k]!.y - points[k - 1]!.y, points[k]!.x - points[k - 1]!.x);
    const b = Math.atan2(points[k + 1]!.y - points[k]!.y, points[k + 1]!.x - points[k]!.x);
    turn += ((((b - a) * 180) / Math.PI + 540) % 360) - 180;
  }
  return turn;
}

// The learner's frame from the base kana's strokes alone, so the marks are placed and sized against what they wrote.
function baseFrame(input: StrokeInput, first: number): Frame {
  const pairs = input.accepted.slice(0, first).map((points, i) => ({
    drawn: resample(points),
    reference: resample(input.references[i]!),
    weight: Math.max(pathLength(input.references[i]!), 12),
  }));
  return fitFrame(pairs, MARK_LIMITS.scale);
}

function measure(input: StrokeInput, { kind, first }: Diacritics): MarkMeasurement {
  const index = input.accepted.length;
  const frame = baseFrame(input, first);
  const expected = applyFrame(frame, resample(input.references[index]!));
  const drawn = resample(input.drawn);
  const { width, height } = extent(drawn);
  const size = sizeOf(drawn, kind);
  const chord = distance(drawn[0]!, drawn.at(-1)!);
  return {
    frame,
    expected,
    size,
    guideSize: sizeOf(expected, kind),
    placement: distance(centroid(drawn), centroid(expected)) / (UNITS * frame.scale),
    dash:
      kind === "dakuten"
        ? {
            bend: chord === 0 ? 1 : pathLength(drawn) / chord,
            crossesOtherMark: index > first && crossings(drawn, resample(input.accepted[first]!)).length > 0,
          }
        : null,
    circle:
      kind === "handakuten"
        ? {
            pathToSize: size === 0 ? 0 : pathLength(drawn) / size,
            gap: size === 0 ? 1 : chord / size,
            turn: Math.abs(totalTurn(drawn)),
            roundness: Math.max(width, height) === 0 ? 0 : Math.min(width, height) / Math.max(width, height),
          }
        : null,
  };
}

const tooBig = (m: MarkMeasurement) => m.size > m.guideSize * MARK_LIMITS.maxSize;

const bent = (m: MarkMeasurement) => m.dash !== null && m.dash.bend > MARK_LIMITS.dash.maxBend;

const circleLike = ({ circle }: MarkMeasurement) => {
  if (!circle) return true;
  const { minPathToSize, maxGap, minTurnDegrees, minRoundness } = MARK_LIMITS.circle;
  return circle.pathToSize >= minPathToSize && circle.roundness >= minRoundness && (circle.gap <= maxGap || circle.turn >= minTurnDegrees);
};

const spot = (at: Point): Mark => ({ kind: "spot", at });

const reject = (reason: "shape" | "position", note: Note): Judgement => ({ ok: false, reason, notes: [note] });

// The second ゛ dash sits on the wrong side of the first, so they were drawn the wrong way round. The dashes are too
// close for placement alone to tell, so this compares which way the second lies from the first against the guide.
function dashesSwapped(input: StrokeInput, { kind, first }: Diacritics): boolean {
  if (kind !== "dakuten" || input.accepted.length !== first + 1) return false;
  const [guideFirst, guideSecond] = [centroid(input.references[first]!), centroid(input.references[first + 1]!)];
  const [drawnFirst, drawnSecond] = [centroid(input.accepted[first]!), centroid(input.drawn)];
  const guide = { x: guideSecond.x - guideFirst.x, y: guideSecond.y - guideFirst.y };
  const drawn = { x: drawnSecond.x - drawnFirst.x, y: drawnSecond.y - drawnFirst.y };
  return guide.x * drawn.x + guide.y * drawn.y < 0;
}

// ゛ and ゜ by their own rules: small, in place, two dashes that don't cross, or anything roughly round, either way round.
function judgeMark(input: StrokeInput, diacritics: Diacritics): Judgement {
  const m = measure(input, diacritics);
  const drawn = resample(input.drawn);
  const nudge: Note = {
    message: "Right mark, but it belongs where the arrow points.",
    mark: { kind: "arrow", from: centroid(drawn), to: centroid(m.expected) },
    fix: { kind: "shift", by: { x: centroid(m.expected).x - centroid(drawn).x, y: centroid(m.expected).y - centroid(drawn).y } },
  };
  if (!circleLike(m)) return reject("shape", { message: "Draw a small circle here.", mark: spot(centroid(m.expected)) });
  if (m.dash?.crossesOtherMark) return reject("shape", { message: "The two marks shouldn't cross.", mark: spot(centroid(drawn)) });
  if (bent(m)) return reject("shape", { message: "Make this mark a short dash.", mark: spot(centroid(drawn)) });
  if (tooBig(m))
    return reject("shape", { message: "Keep the mark small, well under the size of the strokes around it.", mark: spot(centroid(drawn)) });
  if (m.placement > MARK_LIMITS.placement.reject) return reject("position", nudge);
  if (dashesSwapped(input, diacritics))
    return {
      ok: false,
      reason: "order",
      rewind: 1,
      notes: [
        { message: "The two marks are the wrong way round: this one comes first. Start again from it at the circle.", mark: spot(input.drawn[0]!) },
      ],
    };
  return { ok: true, notes: m.placement > MARK_LIMITS.placement.note ? [{ ...nudge, message: "It sits a little off; nudge it the way the arrow points." }] : [] };
}

function inspectMark(input: StrokeInput, diacritics: Diacritics): Inspection {
  const m = measure(input, diacritics);
  const drawn = resample(input.drawn);
  const checks: Check[] = [
    {
      label: "Size",
      value: `${m.size.toFixed(1)} (guide ${m.guideSize.toFixed(1)})`,
      limit: `≤ ${MARK_LIMITS.maxSize}× guide`,
      passed: !tooBig(m),
      about: "Length of a ゛ dash, or width of a ゜ circle, against the guide's mark at the size of your character.",
    },
    {
      label: "Placement",
      value: m.placement.toFixed(2),
      limit: `note > ${MARK_LIMITS.placement.note}, reject > ${MARK_LIMITS.placement.reject}`,
      passed: m.placement <= MARK_LIMITS.placement.note,
      about: "Distance from where the mark belongs, fitted to the base kana you wrote, as a share of your character's size.",
    },
  ];
  if (m.dash)
    checks.push(
      {
        label: "Straightness",
        value: m.dash.bend.toFixed(2),
        limit: `≤ ${MARK_LIMITS.dash.maxBend}`,
        passed: !bent(m),
        about: "Length along the mark over the distance between its ends; 1 is perfectly straight. Direction doesn't matter.",
      },
      {
        label: "Crosses the other mark",
        value: m.dash.crossesOtherMark ? "yes" : "no",
        limit: "no",
        passed: !m.dash.crossesOtherMark,
        about: "The two dashes of ゛ sit side by side.",
      },
      {
        label: "Mark order",
        value: dashesSwapped(input, diacritics) ? "swapped" : "in order",
        limit: "in order",
        passed: !dashesSwapped(input, diacritics),
        about: "For the second dash: whether it lies the same way from the first as the guide's second does. Swapped dashes are rewound and shown, not counted against you.",
      },
    );
  if (m.circle)
    checks.push({
      label: "Circle-like",
      value: `round ${m.circle.roundness.toFixed(2)}, around ${m.circle.pathToSize.toFixed(1)}×, gap ${m.circle.gap.toFixed(2)}, turns ${m.circle.turn.toFixed(0)}°`,
      limit: `round ≥ ${MARK_LIMITS.circle.minRoundness}, around ≥ ${MARK_LIMITS.circle.minPathToSize}×, gap ≤ ${MARK_LIMITS.circle.maxGap} or turns ≥ ${MARK_LIMITS.circle.minTurnDegrees}°`,
      passed: circleLike(m),
      about: "Any roughly round loop counts, started anywhere and drawn either way: not too flat, goes most of the way round, and closes up or turns most of a lap.",
    });
  const references = input.references.map((r) => applyFrame(m.frame, resample(r)));
  return {
    checks,
    figures: [
      {
        caption: "Guide fitted to your base kana",
        shapes: [
          ...references.map((points) => ({ kind: "line" as const, points, role: "other" as const })),
          ...input.accepted.map((points) => ({ kind: "line" as const, points, role: "accepted" as const })),
          { kind: "line", points: m.expected, role: "reference" },
          { kind: "line", points: drawn, role: "drawn" },
        ],
      },
    ],
  };
}

const markFor = (input: StrokeInput) =>
  input.diacritics && input.accepted.length >= input.diacritics.first ? input.diacritics : undefined;

// Decorator: the wrapped grader judges the base kana, and ゛ ゜ strokes get the rules above whichever grader is chosen.
export function withDiacritics(grader: Grader): Grader {
  return {
    ...grader,
    judge(input) {
      const mark = markFor(input);
      return mark ? judgeMark(input, mark) : grader.judge(input);
    },
    inspect(input) {
      const mark = markFor(input);
      return mark ? inspectMark(input, mark) : grader.inspect(input);
    },
  };
}
