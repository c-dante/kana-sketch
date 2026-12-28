import { applyFrame, distance, fitFrame, pathLength, resample, type Point } from "./geometry";
import type { Check, Grader, StrokeInput } from "./grader";

export const LOOK_ALIKE_LIMITS = { scale: { min: 0.2, max: 4 }, minWeight: 12, gapRatio: 0.7 };

const UNITS = 109;

// How far a whole drawing is from a kana's guide laid over it, as a share of the character's size.
function characterGap(drawn: Point[][], references: Point[][]): number {
  const pairs = drawn.map((points, i) => {
    const reference = resample(references[i]!);
    return { drawn: resample(points), reference, weight: Math.max(pathLength(reference), LOOK_ALIKE_LIMITS.minWeight) };
  });
  const frame = fitFrame(pairs, LOOK_ALIKE_LIMITS.scale);
  const total = pairs.reduce((sum, p) => sum + p.weight, 0);
  const strayed = pairs.reduce((sum, { drawn, reference, weight }) => {
    const placed = applyFrame(frame, reference);
    return sum + (weight * drawn.reduce((gap, p, k) => gap + distance(p, placed[k]!), 0)) / drawn.length;
  }, 0);
  return strayed / total / (UNITS * frame.scale);
}

// Once this stroke finishes the base kana, how near the drawing is to it and to the nearest other kana; null before then.
function compare(input: StrokeInput): { asked: number; nearest: { char: string; gap: number } } | null {
  const { lookAlikes = [], accepted, drawn, references } = input;
  const strokes = [...accepted, drawn];
  if (lookAlikes[0]?.references.length !== strokes.length) return null;
  const nearest = lookAlikes
    .map(({ char, references }) => ({ char, gap: characterGap(strokes, references) }))
    .reduce((best, other) => (other.gap < best.gap ? other : best));
  return { asked: characterGap(strokes, references), nearest };
}

const mistaken = ({ asked, nearest }: NonNullable<ReturnType<typeof compare>>) =>
  nearest.gap < asked * LOOK_ALIKE_LIMITS.gapRatio;

// Whether every earlier stroke passes too: one kept despite a rejection, or overruled, already explains a drawing that's off.
const allPassed = (grader: Grader, input: StrokeInput) =>
  input.accepted.every((drawn, i) => grader.judge({ ...input, drawn, accepted: input.accepted.slice(0, i) }).ok);

function lookAlikeCheck(input: StrokeInput): Check[] {
  const result = compare(input);
  if (!result) return [];
  return [
    {
      label: "Whole character",
      value: `${result.asked.toFixed(3)}, nearest other ${result.nearest.char} ${result.nearest.gap.toFixed(3)}`,
      limit: `other ≥ ${LOOK_ALIKE_LIMITS.gapRatio}× this`,
      passed: !mistaken(result),
      about:
        "Average distance between your finished character and the guide laid over it, as a share of its size, against " +
        "the nearest other kana with as many strokes. Rejects the whole character when another fits much better and every stroke passed.",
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
