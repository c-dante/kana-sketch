import { kanaFor } from "./data/kana.ts";
import type { Point } from "./stroke/geometry";
import type { MistakeReason, StrokeInput } from "./stroke/grader";
import { targetFor } from "./stroke/target.ts";

export const EXAMPLES_ENDPOINT = "/__examples";

export const ATTEMPT_LABELS = ["accept", "reject"] as const;

export type AttemptLabel = (typeof ATTEMPT_LABELS)[number];

export type StrokeAttempt = {
  expectedStroke: number;
  verdict: "ok" | MistakeReason;
  grader?: string;
  points: Point[];
  label?: AttemptLabel;
  overruled?: boolean;
  // Rejected but left in place, as the Settings demo pad does, so later strokes were judged with it there.
  kept?: boolean;
  // How many strokes before this one were wrong too: they were taken back to be redrawn or, when an out-of-order stroke
  // was kept, it went in before them.
  rewind?: number;
};

export type SavedExample = { file: string; example: DrawingExample };

export type ExampleChange = { attempt: number; label: AttemptLabel | null } | { note: string } | { addressed: boolean };

export async function listExamples(): Promise<SavedExample[]> {
  const response = await fetch(EXAMPLES_ENDPOINT);
  if (!response.ok) throw new Error(await response.text());
  return response.json();
}

// Relabel one attempt, rewrite the note, or mark a saved example addressed, returning it as saved.
export async function updateExample(file: string, change: ExampleChange): Promise<DrawingExample> {
  const response = await fetch(`${EXAMPLES_ENDPOINT}/${encodeURIComponent(file)}`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(change),
  });
  if (!response.ok) throw new Error(await response.text());
  return response.json();
}

// Remove a saved example that no longer says anything about the current graders.
export async function deleteExample(file: string): Promise<void> {
  const response = await fetch(`${EXAMPLES_ENDPOINT}/${encodeURIComponent(file)}`, { method: "DELETE" });
  if (!response.ok) throw new Error(await response.text());
}

// `id` is given out by the dev server when saved and kept when others are deleted, so "#14" keeps naming the same drawing.
export type DrawingExample = {
  id: number;
  char: string;
  mode: "trace" | "recall";
  note: string;
  savedAt: string;
  attempts: StrokeAttempt[];
  references: Point[][];
  addressed?: boolean;
  // Where a reported drawing came from, like "feedback:<KV key>", so pulling feedback again skips it.
  source?: string;
};

const round = (points: Point[]) => points.map(({ x, y }) => ({ x: Math.round(x * 10) / 10, y: Math.round(y * 10) / 10 }));

export type PadDrawing = Pick<DrawingExample, "char" | "mode" | "attempts" | "references">;

// A drawing session as it's saved or reported, with points rounded to a tenth of a unit to keep it small.
export const compactDrawing = (drawing: PadDrawing): PadDrawing => ({
  ...drawing,
  attempts: drawing.attempts.map((a) => ({ ...a, points: round(a.points) })),
  references: drawing.references.map(round),
});

// Each saved attempt as a grader would have seen it: the strokes accepted, overruled or kept in place before it.
export function replayAttempts(example: DrawingExample): { attempt: StrokeAttempt; input: StrokeInput }[] {
  const accepted: Point[][] = [];
  const target = { ...targetFor(kanaFor(example.char)), references: example.references };
  return example.attempts.map((attempt) => {
    if (accepted.length !== attempt.expectedStroke)
      throw new Error(`Attempt at stroke ${attempt.expectedStroke + 1} follows ${accepted.length} accepted strokes; the example is out of order`);
    const input = { ...target, drawn: attempt.points, accepted: [...accepted] };
    if (attempt.kept && attempt.verdict === "order" && attempt.rewind && !attempt.overruled) accepted.splice(accepted.length - attempt.rewind, 0, attempt.points);
    else if (attempt.verdict === "ok" || attempt.overruled || attempt.kept) accepted.push(attempt.points);
    else if (attempt.rewind) accepted.splice(accepted.length - attempt.rewind);
    return { attempt, input };
  });
}
