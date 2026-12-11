import { readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { replayAttempts, type DrawingExample } from "../examples";
import { GRADERS } from "./graders";

const EXAMPLES_DIR = new URL("../../examples/", import.meta.url);

const KNOWN_MISSES: Record<string, Set<string>> = {
  alignment: new Set(["2026-11-22T07-03-33-631Z-え.json#1", "2026-11-28T21-12-01-675Z-か.json#2"]),
  structure: new Set(["2026-11-28T21-12-34-853Z-き.json#3"]),
};

const labelled = readdirSync(EXAMPLES_DIR)
  .filter((file) => file.endsWith(".json"))
  .sort()
  .flatMap((file) => {
    const example = JSON.parse(readFileSync(new URL(file, EXAMPLES_DIR), "utf8")) as DrawingExample;
    let replayed;
    try {
      replayed = replayAttempts(example);
    } catch (error) {
      throw new Error(`examples/${file} (#${example.id}) can't be replayed: ${error}. Delete it in /grader.html`);
    }
    return replayed.flatMap(({ attempt, input }, index) =>
      attempt.label ? [{ id: `${file}#${index}`, char: example.char, attempt, input, label: attempt.label }] : [],
    );
  });

for (const grader of GRADERS) {
  describe(`${grader.name} grader against labelled drawings in examples/`, () => {
    const misses = KNOWN_MISSES[grader.id];

    it("has a known-miss list, and every miss on it is still present and labelled", () => {
      expect(misses, `add ${grader.id} to KNOWN_MISSES, even with an empty set`).toBeDefined();
      const ids = new Set(labelled.map((l) => l.id));
      expect([...(misses ?? [])].filter((id) => !ids.has(id))).toEqual([]);
    });

    for (const { id, char, attempt, input, label } of labelled) {
      const test = misses?.has(id) ? it.fails : it;
      test(`${label}s ${id} (${char} stroke ${attempt.expectedStroke + 1})`, () => {
        expect(grader.judge(input).ok ? "accept" : "reject").toBe(label);
      });
    }
  });
}
