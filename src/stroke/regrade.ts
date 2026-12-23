import type { Point } from "./geometry";
import type { Grader, Judgement, Target } from "./grader";

export type GradedStroke = { points: Point[]; judgement: Judgement };

// Judge strokes already drawn with another grader, each against every stroke before it, rejected or not. Strokes past
// the character's count aren't judged.
export function regrade(grader: Grader, strokes: Point[][], target: Target): GradedStroke[] {
  const graded = strokes.slice(0, target.references.length);
  return graded.map((drawn, i) => ({
    points: drawn,
    judgement: grader.judge({ ...target, drawn, accepted: graded.slice(0, i) }),
  }));
}
