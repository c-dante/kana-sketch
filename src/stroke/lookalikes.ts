import { applyFrame, distance, fitFrame, headingGap, pathLength, resample, rotate, shapeGap, type Point } from "./geometry";
import type { Check, Grader, StrokeInput } from "./grader";

export const LOOK_ALIKE_LIMITS = { scale: { min: 0.2, max: 4 }, minWeight: 12, minTiltLength: 25, gapRatio: 0.7, shapeRatio: 1.25 };

const UNITS = 109;

// `gap` is how far a whole drawing is from a kana's guide laid over it, as a share of the character's size. `shape` is
// how differently its strokes are shaped, wherever they sit.
type Fit = { gap: number; shape: number };

// How differently a stroke is shaped with its tilt taken out, which means nothing for the shortest strokes.
function strokeShapeGap(drawn: Point[], reference: Point[]): number {
  if (pathLength(reference) < LOOK_ALIKE_LIMITS.minTiltLength) return shapeGap(drawn, reference);
  return shapeGap(rotate(drawn, -headingGap(drawn, reference).tilt), reference);
}

function characterFit(drawn: Point[][], references: Point[][]): Fit {
  const pairs = drawn.map((points, i) => {
    const reference = resample(references[i]!);
    return { drawn: resample(points), reference, weight: Math.max(pathLength(reference), LOOK_ALIKE_LIMITS.minWeight) };
  });
  const frame = fitFrame(pairs, LOOK_ALIKE_LIMITS.scale);
  const total = pairs.reduce((sum, p) => sum + p.weight, 0);
  const average = (of: (pair: (typeof pairs)[number]) => number) => pairs.reduce((sum, p) => sum + p.weight * of(p), 0) / total;
  const strayed = average(({ drawn, reference }) => {
    const placed = applyFrame(frame, reference);
    return drawn.reduce((gap, p, k) => gap + distance(p, placed[k]!), 0) / drawn.length;
  });
  return { gap: strayed / (UNITS * frame.scale), shape: average((p) => strokeShapeGap(p.drawn, p.reference)) };
}

type Comparison = { asked: Fit; nearest: Fit & { char: string } };

// Once this stroke finishes the base kana, how well the drawing fits it and the nearest other kana; null before then.
function compare(input: StrokeInput): Comparison | null {
  const { lookAlikes = [], accepted, drawn, references } = input;
  const strokes = [...accepted, drawn];
  if (lookAlikes[0]?.references.length !== strokes.length) return null;
  const nearest = lookAlikes
    .map(({ char, references }) => ({ char, ...characterFit(strokes, references) }))
    .reduce((best, other) => (other.gap < best.gap ? other : best));
  return { asked: characterFit(strokes, references), nearest };
}

// Strokes shaped clearly more like the kana asked for, as the corner of ら is next to う, aren't another kana, only out of place.
const mistaken = ({ asked, nearest }: Comparison) =>
  nearest.gap < asked.gap * LOOK_ALIKE_LIMITS.gapRatio && nearest.shape <= asked.shape * LOOK_ALIKE_LIMITS.shapeRatio;

// Whether every earlier stroke passes too: one kept despite a rejection, or overruled, already explains a drawing that's off.
const allPassed = (grader: Grader, input: StrokeInput) =>
  input.accepted.every((drawn, i) => grader.judge({ ...input, drawn, accepted: input.accepted.slice(0, i) }).ok);

function lookAlikeCheck(input: StrokeInput): Check[] {
  const result = compare(input);
  if (!result) return [];
  const { asked, nearest } = result;
  return [
    {
      label: "Whole character",
      value: `${asked.gap.toFixed(3)} (shape ${asked.shape.toFixed(2)}), nearest other ${nearest.char} ${nearest.gap.toFixed(3)} (shape ${nearest.shape.toFixed(2)})`,
      limit: `other ≥ ${LOOK_ALIKE_LIMITS.gapRatio}× this, or its shape > ${LOOK_ALIKE_LIMITS.shapeRatio}× this`,
      passed: !mistaken(result),
      about:
        "Average distance between your finished character and the guide laid over it, as a share of its size, against " +
        "the nearest other kana with as many strokes, and how differently the strokes are shaped. Rejects the whole " +
        "character when another fits much better, its strokes are shaped about as well or better, and every stroke passed.",
    },
  ];
}

// Decorator: strokes can each pass and still add up to another kana, like コ for マ, so the finished one is compared
// with every kana it could be.
export function withLookAlikeCheck(grader: Grader): Grader {
  return {
    ...grader,
    judge(input) {
      const judgement = grader.judge(input);
      if (!judgement.ok) return judgement;
      const result = compare(input);
      if (!result || !mistaken(result) || !allPassed(grader, input)) return judgement;
      return {
        ok: false,
        reason: "shape",
        rewind: input.accepted.length,
        notes: [{ message: `This looks more like ${result.nearest.char}. Start again from the first stroke.` }],
      };
    },
    inspect(input) {
      const inspection = grader.inspect(input);
      return { ...inspection, checks: [...inspection.checks, ...lookAlikeCheck(input)] };
    },
  };
}
