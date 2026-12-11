import type { Point } from "./geometry";

export type MistakeReason = "order" | "direction" | "position" | "shape";

export type Mark = { at: Point; radius: number };

export type Note = { message: string; mark?: Mark };

export type Judgement = { ok: true; notes: Note[] } | { ok: false; reason: MistakeReason; notes: [Note, ...Note[]] };

export type StrokeInput = { drawn: Point[]; accepted: Point[][]; references: Point[][] };

export type Check = { label: string; value: string; limit: string; passed: boolean; about: string };

export type Shape =
  | { kind: "line"; points: Point[]; role: "reference" | "drawn" | "pair" | "accepted" | "other" }
  | { kind: "dot"; at: Point; role: "reference" | "drawn" };

export type Figure = { caption: string; shapes: Shape[] };

export type Inspection = { checks: Check[]; figures: Figure[] };

export type Grader = {
  id: string;
  name: string;
  about: string;
  judge: (input: StrokeInput) => Judgement;
  inspect: (input: StrokeInput) => Inspection;
};

// The reference stroke the learner should be drawing next, failing loudly when the character is already complete.
export function expectedStroke({ accepted, references }: StrokeInput): Point[] {
  const expected = references[accepted.length];
  if (!expected)
    throw new Error(`All ${references.length} strokes are already accepted; stop grading once the character is complete`);
  return expected;
}
