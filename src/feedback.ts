import type { PadDrawing } from "./examples";

export const FEEDBACK_PATH = "/feedback";

export const FEEDBACK_KINDS = ["bug", "idea", "other"] as const;

export type FeedbackKind = (typeof FEEDBACK_KINDS)[number];

export const FEEDBACK_KIND_LABELS: Record<FeedbackKind, string> = { bug: "Bug", idea: "Idea", other: "Other" };

export const FEEDBACK_LIMITS = { message: 2000, contact: 200, diagnostics: 8000, drawing: 48_000, body: 64_000 } as const;

const DRAWING_MODES = ["trace", "recall"] as const;

export type Diagnostics = {
  version: string;
  commit: string;
  userAgent: string;
  language: string;
  audio: string;
  voices: { name: string; lang: string; local: boolean; chosen: boolean }[];
};

// A kana drawn on the pad, attached so the report can become a grader example.
export type FeedbackDrawing = PadDrawing;

export type FeedbackRequest = { message: string; kind: FeedbackKind; contact?: string; diagnostics?: Diagnostics; drawing?: FeedbackDrawing };

export type Feedback = {
  message: string;
  kind: FeedbackKind;
  contact: string | null;
  diagnostics: Record<string, unknown> | null;
  drawing: FeedbackDrawing | null;
};

export type Validation = { ok: true; feedback: Feedback } | { ok: false; error: string };

const fail = (error: string): Validation => ({ ok: false, error });

const isObject = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null && !Array.isArray(value);

// Why a drawing can't be stored, or null when it's well formed.
function drawingError(drawing: unknown): string | null {
  if (!isObject(drawing)) return "drawing must be an object, or left out";
  if (typeof drawing.char !== "string" || [...drawing.char].length !== 1) return "drawing.char must be a single kana";
  if (!DRAWING_MODES.includes(drawing.mode as FeedbackDrawing["mode"])) return `drawing.mode must be one of ${DRAWING_MODES.join(", ")}`;
  if (!Array.isArray(drawing.attempts) || drawing.attempts.length === 0) return "drawing.attempts must list at least one stroke";
  if (!Array.isArray(drawing.references)) return "drawing.references must be an array of reference strokes";
  if (JSON.stringify(drawing).length > FEEDBACK_LIMITS.drawing) return `drawing must be at most ${FEEDBACK_LIMITS.drawing} characters of JSON`;
  return null;
}

// A feedback entry from a request body, or an error naming the field to fix. Mirrors the feedback Worker's check.
export function validateFeedback(body: unknown): Validation {
  if (!isObject(body)) return fail("Send a JSON object with message and kind");
  const { message, kind, contact, diagnostics, drawing } = body;

  if (typeof message !== "string" || !message.trim()) return fail("message must be a non-empty string");
  if (message.trim().length > FEEDBACK_LIMITS.message) return fail(`message must be at most ${FEEDBACK_LIMITS.message} characters`);
  if (!FEEDBACK_KINDS.includes(kind as FeedbackKind)) return fail(`kind must be one of ${FEEDBACK_KINDS.join(", ")}`);
  if (contact !== undefined && (typeof contact !== "string" || contact.length > FEEDBACK_LIMITS.contact))
    return fail(`contact must be a string of at most ${FEEDBACK_LIMITS.contact} characters, or left out`);
  if (diagnostics !== undefined && !isObject(diagnostics)) return fail("diagnostics must be an object, or left out");
  if (diagnostics && JSON.stringify(diagnostics).length > FEEDBACK_LIMITS.diagnostics)
    return fail(`diagnostics must be at most ${FEEDBACK_LIMITS.diagnostics} characters of JSON`);
  const badDrawing = drawing === undefined ? null : drawingError(drawing);
  if (badDrawing) return fail(badDrawing);

  return {
    ok: true,
    feedback: {
      message: message.trim(),
      kind: kind as FeedbackKind,
      contact: contact?.trim() || null,
      diagnostics: diagnostics ?? null,
      drawing: (drawing as FeedbackDrawing | undefined) ?? null,
    },
  };
}
