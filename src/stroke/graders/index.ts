import { withDiacritics } from "../diacritics";
import { withOrderCheck } from "../order";
import { withLookAlikeCheck } from "../lookalikes";
import type { Grader } from "../grader";
import { alignmentGrader } from "./alignment";
import { structureGrader } from "./structure";

export const GRADERS: Grader[] = [alignmentGrader, structureGrader].map((grader) =>
  withDiacritics(withLookAlikeCheck(withOrderCheck(grader))),
);

export const DEFAULT_GRADER = graderById(structureGrader.id);

// Look up a grader by id, failing with the ids that exist.
export function graderById(id: string): Grader {
  const grader = GRADERS.find((g) => g.id === id);
  if (!grader) throw new Error(`No grader "${id}"; use one of ${GRADERS.map((g) => g.id).join(", ")}`);
  return grader;
}
