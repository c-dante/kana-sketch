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
};

export type SavedExample = { file: string; example: DrawingExample };

export async function listExamples(): Promise<SavedExample[]> {
  const response = await fetch(EXAMPLES_ENDPOINT);
  if (!response.ok) throw new Error(await response.text());
  return response.json();
}

export async function labelAttempt(file: string, attempt: number, label: AttemptLabel | null): Promise<DrawingExample> {
  const response = await fetch(`${EXAMPLES_ENDPOINT}/${encodeURIComponent(file)}`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ attempt, label }),
  });
  if (!response.ok) throw new Error(await response.text());
  return response.json();
}

export type DrawingExample = {
  char: string;
  mode: "trace" | "recall";
  note: string;
  savedAt: string;
  attempts: StrokeAttempt[];
  references: Point[][];
};

const round = (points: Point[]) => points.map(({ x, y }) => ({ x: Math.round(x * 10) / 10, y: Math.round(y * 10) / 10 }));

// Send a drawing session to the dev server, returning the saved file path.
export async function saveExample(example: Omit<DrawingExample, "savedAt">): Promise<string> {
  const body: DrawingExample = {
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

// Each saved attempt as a grader would have seen it: the strokes accepted before it in the same session.
export function replayAttempts(example: DrawingExample): { attempt: StrokeAttempt; input: StrokeInput }[] {
  const accepted: Point[][] = [];
  return example.attempts.map((attempt) => {
    if (accepted.length !== attempt.expectedStroke)
      throw new Error(`Attempt at stroke ${attempt.expectedStroke + 1} follows ${accepted.length} accepted strokes; the example is out of order`);
    const input = { drawn: attempt.points, accepted: [...accepted], references: example.references };
    if (attempt.verdict === "ok") accepted.push(attempt.points);
    return { attempt, input };
  });
}
