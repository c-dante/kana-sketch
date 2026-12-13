import { diacriticsOf, kanaFor } from "./data/kana";
import type { Point } from "./stroke/geometry";
import type { MistakeReason, StrokeInput } from "./stroke/grader";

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
};

const round = (points: Point[]) => points.map(({ x, y }) => ({ x: Math.round(x * 10) / 10, y: Math.round(y * 10) / 10 }));

// Send a drawing session to the dev server, returning the saved file path.
export async function saveExample(example: Omit<DrawingExample, "savedAt" | "id" | "addressed">): Promise<string> {
  const body: Omit<DrawingExample, "id"> = {
    ...example,
    savedAt: new Date().toISOString(),
    attempts: example.attempts.map((a) => ({ ...a, points: round(a.points) })),
    references: example.references.map(round),
  };
  const response = await fetch(EXAMPLES_ENDPOINT, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!response.ok) throw new Error(await response.text());
  const { file } = (await response.json()) as { file: string };
  return file;
}

// Each saved attempt as a grader would have seen it: the strokes accepted, overruled or kept in place before it.
export function replayAttempts(example: DrawingExample): { attempt: StrokeAttempt; input: StrokeInput }[] {
  const accepted: Point[][] = [];
  const diacritics = diacriticsOf(kanaFor(example.char));
  return example.attempts.map((attempt) => {
    if (accepted.length !== attempt.expectedStroke)
      throw new Error(`Attempt at stroke ${attempt.expectedStroke + 1} follows ${accepted.length} accepted strokes; the example is out of order`);
    const input = { drawn: attempt.points, accepted: [...accepted], references: example.references, diacritics };
    if (attempt.verdict === "ok" || attempt.overruled || attempt.kept) accepted.push(attempt.points);
    return { attempt, input };
  });
}
