import type { Grader, Judgement, StrokeInput } from "./grader";

// The previous stroke and this one drawn the wrong way round: each passes in the other's place. Null when they don't.
function swappedWithPrevious(grader: Grader, input: StrokeInput): Judgement | null {
  const previous = input.accepted.length - 1;
  if (previous < 0) return null;
  const before = input.accepted.slice(0, previous);
  if (!grader.judge({ ...input, accepted: before }).ok) return null;
  if (!grader.judge({ ...input, drawn: input.accepted[previous]!, accepted: [...before, input.drawn] }).ok) return null;
  return {
    ok: false,
    reason: "order",
    rewind: 1,
    notes: [
      {
        message: `These two strokes are the wrong way round: this one is stroke ${previous + 1}. Start again from it at the circle.`,
        mark: { kind: "spot", at: input.drawn[0]! },
      },
    ],
  };
}

// Catches two strokes drawn in swapped order, which neither stroke shows alone: a lone bar of ヲ fits stroke 1 or 2.
export function withOrderCheck(grader: Grader): Grader {
  return {
    ...grader,
    judge(input) {
      const judgement = grader.judge(input);
      if (judgement.ok || judgement.reason === "order") return judgement;
      return swappedWithPrevious(grader, input) ?? judgement;
    },
  };
}
