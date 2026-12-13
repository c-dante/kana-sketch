import { describe, expect, it } from "vitest";
import { ALL_CHARS, kanaFor, lessonOrder } from "../data/kana";
import { CONFUSABLE, SAME_SOUND, pickChoices } from "./choices";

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

  it("keeps every option in the answer's script, so no two options share a sound", () => {
    for (let run = 0; run < 50; run++) {
      const choices = pickChoices("カ", ["か", "き", "く", "カ"]);
      expect(choices.every((c) => lessonOrder("katakana").includes(c))).toBe(true);
    }
  });

  it("never offers a kana that sounds the same, and puts the learned ones of the answer's ゛ ゜ family first", () => {
    const learned = ["か", "と", "や", "ひ", "は", "ば", "ぱ", "じ", "ぢ"];
    for (let run = 0; run < 50; run++) {
      expect(pickChoices("ぢ", learned)).not.toContain("じ");
      expect(pickChoices("ぱ", learned).filter((c) => ["は", "ば"].includes(c))).toHaveLength(2);
    }
  });

  it("only groups real kana, each group within one script", () => {
    for (const groups of [CONFUSABLE, SAME_SOUND]) {
      expect(groups.flat().filter((c) => !ALL_CHARS.includes(c))).toEqual([]);
      expect(groups.filter((group) => new Set(group.map((c) => kanaFor(c).script)).size > 1)).toEqual([]);
    }
  });

  it("rejects an answer that is not kana", () => {
    expect(() => pickChoices("A", [])).toThrow(/kana/);
  });
});
