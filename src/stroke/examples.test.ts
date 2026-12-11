import { readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { replayAttempts, type DrawingExample } from "../examples";
import { DEFAULT_GRADER } from "./graders";

const EXAMPLES_DIR = new URL("../../examples/", import.meta.url);

const KNOWN_MISSES = new Set([
  "2026-11-22T07-03-33-631Z-え.json#1",
  "2026-11-28T21-12-01-675Z-か.json#2",
]);

const labelled = readdirSync(EXAMPLES_DIR)
  .filter((file) => file.endsWith(".json"))
  .sort()
  .flatMap((file) => {
    const example = JSON.parse(readFileSync(new URL(file, EXAMPLES_DIR), "utf8")) as DrawingExample;
    return replayAttempts(example).flatMap(({ attempt, input }, index) =>
      attempt.label ? [{ id: `${file}#${index}`, char: example.char, attempt, input, label: attempt.label }] : [],
    );
  });

describe(`${DEFAULT_GRADER.name} grader against labelled drawings in examples/`, () => {
  it("has every known miss still present and labelled", () => {
    const ids = new Set(labelled.map((l) => l.id));
    expect([...KNOWN_MISSES].filter((id) => !ids.has(id))).toEqual([]);
  });

  for (const { id, char, attempt, input, label } of labelled) {
    const test = KNOWN_MISSES.has(id) ? it.fails : it;
    test(`${label}s ${id} (${char} stroke ${attempt.expectedStroke + 1})`, () => {
      expect(DEFAULT_GRADER.judge(input).ok ? "accept" : "reject").toBe(label);
    });
  }
});
