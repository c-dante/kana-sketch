import { describe, expect, it } from "vitest";
import { LESSON_ORDER } from "../data/kana";
import { CONFUSABLE, pickChoices } from "./choices";

describe("flashcard choices", () => {
  it("offers the answer among distinct choices, lookalikes first", () => {
    for (let run = 0; run < 50; run++) {
      const choices = pickChoices("は", ["は"]);
      expect(choices).toHaveLength(4);
      expect(new Set(choices).size).toBe(4);
      expect(choices).toContain("は");
      expect(choices.filter((c) => ["ほ", "ま", "け"].includes(c))).toHaveLength(3);
    }
  });

  it("fills up with learned characters before unlearned ones", () => {
    for (let run = 0; run < 50; run++) {
      const choices = pickChoices("か", ["か", "と", "や", "ひ"]);
      expect(choices.sort()).toEqual(["か", "と", "や", "ひ"].sort());
    }
  });

  it("only groups real hiragana", () => {
    expect(CONFUSABLE.flat().filter((c) => !LESSON_ORDER.includes(c))).toEqual([]);
  });

  it("rejects an answer that is not hiragana", () => {
    expect(() => pickChoices("A", [])).toThrow(/hiragana/);
  });
});
