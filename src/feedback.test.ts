import { describe, expect, it } from "vitest";
import { FEEDBACK_LIMITS, validateFeedback } from "./feedback";

const session = "0f8e5c2a-4b1d-4e7a-9c3f-2d6b8a1e5f40";

const check = (body: object) => validateFeedback({ session, ...body });

describe("validateFeedback", () => {
  it("accepts what the Feedback screen sends, trimming the message and dropping fields it doesn't store", () => {
    const result = check({ message: "  サ never passes  ", kind: "bug", contact: "me", diagnostics: { version: "0.6.0" } });
    expect(result).toEqual({
      ok: true,
      feedback: { session, message: "サ never passes", kind: "bug", diagnostics: { version: "0.6.0" }, drawing: null },
    });
  });

  it("keeps an attached drawing, and rejects one the grader tools couldn't replay", () => {
    const drawing = { char: "サ", mode: "recall", attempts: [{ expectedStroke: 0, verdict: "ok", points: [] }], references: [[]] };
    expect(check({ message: "Rejected my サ", kind: "bug", drawing })).toMatchObject({ ok: true, feedback: { drawing } });
    expect(check({ message: "hi", kind: "bug", drawing: { ...drawing, attempts: [] } })).toEqual({
      ok: false,
      error: "drawing.attempts must list at least one stroke",
    });
  });

  it("names the field to fix", () => {
    expect(validateFeedback({ message: "hi", kind: "bug" })).toEqual({ ok: false, error: "session must be 8–64 letters, digits or dashes, like a UUID" });
    expect(check({ message: "  ", kind: "bug" })).toEqual({ ok: false, error: "message must be a non-empty string" });
    expect(check({ message: "hi", kind: "rant" })).toEqual({ ok: false, error: "kind must be one of bug, idea, other" });
    expect(check({ message: "x".repeat(FEEDBACK_LIMITS.message + 1), kind: "idea" })).toMatchObject({ ok: false });
    expect(check({ message: "hi", kind: "idea", diagnostics: [] })).toMatchObject({ ok: false });
  });
});
