import { describe, expect, it } from "vitest";
import { FEEDBACK_LIMITS, validateFeedback } from "./feedback";

describe("validateFeedback", () => {
  it("accepts what the Feedback screen sends, trimming the message and dropping fields it doesn't store", () => {
    const result = validateFeedback({ message: "  サ never passes  ", kind: "bug", contact: "me", diagnostics: { version: "0.6.0" } });
    expect(result).toEqual({
      ok: true,
      feedback: { message: "サ never passes", kind: "bug", diagnostics: { version: "0.6.0" }, drawing: null },
    });
  });

  it("keeps an attached drawing, and rejects one the grader tools couldn't replay", () => {
    const drawing = { char: "サ", mode: "recall", attempts: [{ expectedStroke: 0, verdict: "ok", points: [] }], references: [[]] };
    expect(validateFeedback({ message: "Rejected my サ", kind: "bug", drawing })).toMatchObject({ ok: true, feedback: { drawing } });
    expect(validateFeedback({ message: "hi", kind: "bug", drawing: { ...drawing, attempts: [] } })).toEqual({
      ok: false,
      error: "drawing.attempts must list at least one stroke",
    });
  });

  it("names the field to fix", () => {
    expect(validateFeedback({ message: "  ", kind: "bug" })).toEqual({ ok: false, error: "message must be a non-empty string" });
    expect(validateFeedback({ message: "hi", kind: "rant" })).toEqual({ ok: false, error: "kind must be one of bug, idea, other" });
    expect(validateFeedback({ message: "x".repeat(FEEDBACK_LIMITS.message + 1), kind: "idea" })).toMatchObject({ ok: false });
    expect(validateFeedback({ message: "hi", kind: "idea", diagnostics: [] })).toMatchObject({ ok: false });
  });
});
