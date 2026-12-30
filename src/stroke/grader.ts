import type { Point } from "./geometry";

export type MistakeReason = "order" | "direction" | "position" | "shape";

// Where a note points on the pad: a small ring on a spot, an arrow for a move, a curved arrow for a turn.
export type Mark =
  | { kind: "spot"; at: Point }
  | { kind: "arrow"; from: Point; to: Point }
  | { kind: "turn"; at: Point; degrees: number };

// A slight change to the learner's own stroke that would have been better, shown by easing a copy of it.
export type Fix = { kind: "rotate"; degrees: number } | { kind: "shift"; by: Point } | { kind: "scale"; factor: number };

export type Note = { message: string; mark?: Mark; fix?: Fix };

// `rewind` is how many already-accepted strokes the mistake shows were wrong too, as when two strokes were swapped
// or the whole drawing is another kana.
export type Judgement =
  | { ok: true; notes: Note[] }
  | { ok: false; reason: MistakeReason; notes: [Note, ...Note[]]; rewind?: number };

// The ゛ or ゜ strokes at the end of a character, from stroke index `first` on.
export type Diacritics = { kind: "dakuten" | "handakuten"; first: number };

// Another kana the drawing could turn out to be, with as many strokes as the base kana.
export type LookAlike = { char: string; references: Point[][] };

// The line a kana's strokes start along: x for one above the other, as in ン, or y for the same height, as in ソ.
export type StartAxis = "x" | "y";

export type Target = { references: Point[][]; diacritics?: Diacritics; lookAlikes?: LookAlike[]; startAxis?: StartAxis };

export type StrokeInput = Target & { drawn: Point[]; accepted: Point[][] };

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
