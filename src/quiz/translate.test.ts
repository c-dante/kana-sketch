import { describe, expect, it } from "vitest";
import { CATEGORIES, PHRASES, type Category } from "./phrases";
import { canSwap, checkAnswer, swapCards, translateCards } from "./translate";

const phrase = (text: string) => {
  const found = PHRASES.find((p) => p.text === text);
  if (!found) throw new Error(`"${text}" isn't in src/data/phrases.json; use a listed phrase in this test`);
  return found;
};

const verdict = (text: string, typed: string) => checkAnswer(phrase(text), typed).kind;

describe("typed answers", () => {
  it("accept every phrase in its own romaji and kana, and no other phrase's unless listed as also right", () => {
    for (const p of PHRASES) {
      expect(checkAnswer(p, p.romaji), p.text).toEqual({ kind: "right" });
      expect(checkAnswer(p, p.text), p.text).toEqual({ kind: "right" });
      for (const also of p.also) expect(checkAnswer(p, also), also).toEqual({ kind: "right", also });
      for (const other of PHRASES)
        if (other !== p && !p.also.includes(other.text)) expect(checkAnswer(p, other.romaji).kind, `${other.text} for ${p.text}`).toBe("wrong");
    }
  });

  it("ignore spacing, capitals and punctuation, and accept common spellings", () => {
    for (const typed of ["Eki wa doko desu ka?", "ekihadokodesuka", "えきは どこですか？", "エキハドコデスカ"])
      expect(verdict("えきはどこですか", typed), typed).toBe("right");
    for (const typed of ["kohi o kudasai", "kōhī o kudasai", "ko-hi- wo kudasai", "koohii wo kudasai"])
      expect(verdict("コーヒーをください", typed), typed).toBe("right");
    for (const typed of ["kombanwa", "konnbannha"]) expect(verdict("こんばんは", typed), typed).toBe("right");
    expect(verdict("しゃしんをとってもいいですか", "syasin o totte mo ii desu ka")).toBe("right");
    expect(verdict("ちかてつはどこですか", "tikatetu wa doko desu ka")).toBe("right");
  });

  it("name the words that are wrong or missing", () => {
    expect(checkAnswer(phrase("これをください"), "kore wa kudasai")).toEqual({ kind: "wrong", slips: [{ part: 1, typed: "wa" }] });
    expect(checkAnswer(phrase("おかいけいをおねがいします"), "okaikei onegaishimasu")).toEqual({ kind: "wrong", slips: [{ part: 1, typed: "" }] });
    expect(checkAnswer(phrase("えきはどこですか"), "eki wa nani desu ka")).toEqual({ kind: "wrong", slips: [{ part: 2, typed: "nani" }] });
    expect(checkAnswer(phrase("えきはどこですか"), "banana")).toEqual({ kind: "wrong", slips: [] });
  });

  it("don't judge what can't be read, like kanji", () => {
    for (const typed of ["駅はどこですか", "ゃ", "?!"]) expect(verdict("えきはどこですか", typed), typed).toBe("unreadable");
  });
});

describe("cards", () => {
  it("translate phrases from the chosen category only", () => {
    const cards = translateCards(100, "transit");
    expect(cards.length).toBeGreaterThan(0);
    for (const { phrase } of cards) expect(phrase.categories).toContain("transit");
  });

  it("swap only the first word of the sentence shown", () => {
    const cards = swapCards(100);
    expect(cards.length).toBeGreaterThan(0);
    for (const { phrase, model } of cards) {
      const rest = (p: typeof phrase) => p.parts.slice(1).map((part) => part.text);
      expect(rest(phrase)).toEqual(rest(model!));
      expect(phrase.parts[0]!.text).not.toBe(model!.parts[0]!.text);
    }
  });

  it("offer swaps exactly where a category has some", () => {
    for (const category of Object.keys(CATEGORIES) as Category[]) expect(canSwap(category), category).toBe(swapCards(10, category).length > 0);
    expect(canSwap("basics")).toBe(false);
    expect(canSwap("transit")).toBe(true);
  });
});
