import type { Grader } from "../grader";
import { alignmentGrader } from "./alignment";
import { structureGrader } from "./structure";

export const GRADERS: Grader[] = [alignmentGrader, structureGrader];

export const DEFAULT_GRADER = alignmentGrader;

const STORAGE_KEY = "kana-sketch:grader";

// Look up a grader by id, failing with the ids that exist.
export function graderById(id: string): Grader {
  const grader = GRADERS.find((g) => g.id === id);
  if (!grader) throw new Error(`No grader "${id}"; use one of ${GRADERS.map((g) => g.id).join(", ")}`);
  return grader;
}

// The grader the pad uses: the dev picker's choice under pnpm dev, otherwise the default.
export function activeGrader(): Grader {
  if (!import.meta.env.DEV) return DEFAULT_GRADER;
  const chosen = localStorage.getItem(STORAGE_KEY);
  return GRADERS.find((g) => g.id === chosen) ?? DEFAULT_GRADER;
}

export function chooseGrader(id: string): Grader {
  const grader = graderById(id);
  localStorage.setItem(STORAGE_KEY, grader.id);
  return grader;
}
