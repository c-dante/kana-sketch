import { readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import type { DrawingExample, StrokeAttempt } from "../examples";
import { gradeStroke } from "./grade";

const EXAMPLES_DIR = new URL("../../examples/", import.meta.url);

const KNOWN_MISSES = new Set([
  "2026-11-22T07-03-33-631Z-え.json#1",
  "2026-11-28T21-12-01-675Z-か.json#2",
]);

const shouldAccept = (attempt: StrokeAttempt) =>
  attempt.review === "agree" ? attempt.verdict === "ok" : attempt.verdict !== "ok";

const labelled = readdirSync(EXAMPLES_DIR)
  .filter((file) => file.endsWith(".json"))
  .sort()
  .flatMap((file) => {
    const example = JSON.parse(readFileSync(new URL(file, EXAMPLES_DIR), "utf8")) as DrawingExample;
    return example.attempts.flatMap((attempt, index) =>
      attempt.review ? [{ id: `${file}#${index}`, example, attempt }] : [],
    );
  });

describe("grader against labelled drawings in examples/", () => {
  it("has every known miss still present and labelled", () => {
    const ids = new Set(labelled.map((l) => l.id));
    expect([...KNOWN_MISSES].filter((id) => !ids.has(id))).toEqual([]);
  });

  for (const { id, example, attempt } of labelled) {
    const expected = shouldAccept(attempt) ? "accept" : "reject";
    const test = KNOWN_MISSES.has(id) ? it.fails : it;
    test(`${expected}s ${id} (${example.char} stroke ${attempt.expectedStroke + 1})`, () => {
      const verdict = gradeStroke(attempt.points, example.references, attempt.expectedStroke);
      expect(verdict.ok ? "accept" : "reject").toBe(expected);
    });
  }
});
