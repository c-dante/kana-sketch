import { describe, expect, it } from "vitest";
import type { Deck } from "../srs/leitner";
import { pickChoices } from "./choices";
import {
  blankIndex,
  CATEGORIES,
  highSyllables,
  kanaIn,
  linePieces,
  linked,
  phraseFrom,
  phraseQueue,
  PHRASES,
  phrasesIn,
  spokenAs,
  syllables,
  words,
  type Category,
  type Phrase,
} from "./phrases";

const SHOWN_AS_IS = new Set(["ー", "ゃ", "ゅ", "ょ", "っ", "ャ", "ュ", "ョ", "ッ", "ェ"]);

const deckOf = (boxes: Record<string, number>): Deck =>
  Object.fromEntries(Object.entries(boxes).map(([char, box]) => [char, { box, due: 0 }]));

const phrase = (text: string): Phrase => phraseFrom({ meaning: "", parts: [[text, "", "noun"]] });

describe("phrases", () => {
  it("are written only in taught kana, plus ー and small kana shown as they are", () => {
    for (const { text } of PHRASES) {
      const unknown = [...text].filter((c) => !kanaIn(phrase(c)).length && !SHOWN_AS_IS.has(c));
      expect(unknown, text).toEqual([]);
    }
  });

  it("have romaji that lines up with their kana", () => {
    for (const p of PHRASES) expect(() => syllables(p), p.text).not.toThrow();
    const romaji = (text: string, r: string) => syllables(phraseFrom({ meaning: "", parts: [[text, r, "noun"]] })).map((s) => s.romaji);
    expect(romaji("いらっしゃいませ", "irasshaimase")).toEqual(["i", "ra", "s", "sha", "i", "ma", "se"]);
    expect(romaji("コーヒー", "koohii")).toEqual(["ko", "o", "hi", "i"]);
    expect(romaji("だいじょうぶ", "daijoubu")).toEqual(["da", "i", "jo", "u", "bu"]);
    expect(romaji("こんにちは", "konnichiwa")).toEqual(["ko", "n", "ni", "chi", "wa"]);
    expect(romaji("チェックイン", "chekkuin")).toEqual(["che", "k", "ku", "i", "n"]);
    expect(() => romaji("これ", "kare")).toThrow(/doesn't line up/);
    const once = phraseFrom({ meaning: "", parts: [["もう", "mou", "adverb"], ["おねがいします", "onegai shimasu", "expression"]] });
    expect(words(once).map((w) => w.map((s) => s.romaji).join(""))).toEqual(["mou", "onegaishimasu"]);
  });

  it("never leave a particle or です alone on a new line", () => {
    const shrine = PHRASES.find((p) => p.text === "じんじゃはどこですか")!;
    const pieces = linePieces(shrine).map((piece) => piece.map((i) => shrine.parts[i]!.text).join(""));
    expect(pieces).toEqual(["じんじゃは", "どこですか"]);
  });

  it("link translation words to the parts they translate", () => {
    const thisOne = phraseFrom({ meaning: "[This one|0], [please|2]", parts: [["これ", "kore", "noun"], ["を", "o", "particle"], ["ください", "kudasai", "verb"]] });
    expect(thisOne.meaning).toBe("This one, please");
    expect(thisOne.gloss).toEqual([
      { text: "This one", parts: [0] },
      { text: ", ", parts: [] },
      { text: "please", parts: [2] },
    ]);
    expect(linked(thisOne, { from: "part", index: 2 })).toEqual({ parts: [2], gloss: [2] });
    expect(linked(thisOne, { from: "gloss", index: 0 })).toEqual({ parts: [0], gloss: [0] });
    expect(linked(thisOne, { from: "part", index: 1 })).toEqual({ parts: [1], gloss: [] });
    expect(linked(thisOne, null)).toEqual({ parts: [], gloss: [] });
    expect(() => phraseFrom({ meaning: "[Hi|3]", parts: [["こんにちは", "konnichiwa", "expression"]] })).toThrow(/part 3/);
    for (const p of PHRASES) expect(p.meaning, p.text).not.toMatch(/[[\]|]/);
  });

  it("speak particles as they sound, so は before いります isn't read as はいります (to enter)", () => {
    const bag = PHRASES.find((p) => p.text === "ふくろはいりますか")!;
    expect(bag.spoken).toBe("ふくろわいりますか");
    expect(PHRASES.find((p) => p.text === "こんにちは")!.spoken).toBe("こんにちは");
  });

  it("reject a part kind with no colour", () => {
    expect(() => phraseFrom({ meaning: "", parts: [["これ", "kore", "pronoun"]] })).toThrow(/unknown part kind "pronoun"/);
  });

  it("hide the least-known kana, a new one first", () => {
    expect(blankIndex(phrase("ありがとう"), deckOf({ あ: 5, り: 2, が: 4, と: 1, う: 3 }))).toBe(3);
    expect(blankIndex(phrase("ありがとう"), deckOf({ あ: 5, り: 2, が: 4, と: 1 }))).toBe(4);
    expect(blankIndex(phrase("コーヒー"), deckOf({ コ: 3, ヒ: 2 }))).toBe(2);
  });

  it("never offer a kana that sounds like the blank as read in the phrase", () => {
    const hello = phraseFrom({ meaning: "", parts: [["こんにちは", "konnichiwa", "expression"]] });
    const { romaji, soundsAlike } = spokenAs(hello, 4);
    expect(romaji).toBe("wa");
    expect(spokenAs(hello, 4).irregular).toBe(true);
    expect(spokenAs(hello, 0).irregular).toBe(false);
    expect(soundsAlike).toContain("わ");
    for (let i = 0; i < 50; i++) expect(pickChoices("は", ["わ", "ほ", "ま", "け", "ね"], Math.random, soundsAlike)).not.toContain("わ");
  });

  it("queue phrases with the fewest new kana first", () => {
    const deck = deckOf({ こ: 1, れ: 1, を: 1, く: 1, だ: 1, さ: 1, い: 1 });
    const queue = phraseQueue(deck, 3).map((p) => p.text);
    expect(queue[0]).toBe("これをください");
    expect(queue).toHaveLength(3);
  });

  it("belong to at least one known category, and queue only from the chosen one", () => {
    for (const p of PHRASES) expect(p.categories.length, p.text).toBeGreaterThan(0);
    for (const category of Object.keys(CATEGORIES) as Category[]) {
      expect(phrasesIn(category).length, category).toBeGreaterThan(0);
      for (const p of phraseQueue({}, 100, category)) expect(p.categories).toContain(category);
    }
    expect(() => phraseFrom({ meaning: "Hi", categories: ["shopping"], parts: [] })).toThrow(/unknown category "shopping"/);
  });

  it("mark high pitch by Tokyo rules, with particles and です carrying on the word before", () => {
    const highs = (parts: string[][]) => {
      const p = phraseFrom({ meaning: "", parts });
      return syllables(p).map((s) => (highSyllables(p).has(s.start) ? "H" : "L")).join("");
    };
    expect(highs([["これ", "kore", "noun", "0"], ["を", "o", "particle"], ["ください", "kudasai", "verb", "3"]])).toBe("LHH" + "LHHL");
    expect(highs([["これ", "kore", "noun", "0"], ["です", "desu", "copula", "1"]])).toBe("LHHL");
    expect(highs([["いくら", "ikura", "noun", "1"], ["です", "desu", "copula", "1"], ["か", "ka", "particle"]])).toBe("HLLLLL");
    expect(highs([["ありがとうございます", "arigatou gozaimasu", "expression", "2 4"]])).toBe("LHLLL" + "LHHHL");
    expect(highs([["こんにちは", "konnichiwa", "expression", "5"]])).toBe("LHHHH");
    expect(() => highs([["おねがいします", "onegai shimasu", "expression", "0"]])).toThrow(/needs 2 accent/);
    expect(() => highs([["これ", "kore", "noun"]])).toThrow(/needs 1 accent/);
    expect(() => highs([["これ", "kore", "noun", "3"]])).toThrow(/only 2/);
    expect(() => highs([["これ", "kore", "noun", "high"]])).toThrow(/whole number/);
    for (const p of PHRASES) expect(() => highSyllables(p), p.text).not.toThrow();
  });
});
