import { ALL_CHARS } from "../data/kana";
import { shuffle } from "./choices";
import { LONG_VOWEL, phrasesIn, readings, SOKUON, VOWELS, type Phrase, type PhraseFilter } from "./phrases";

// A phrase to produce from its meaning; a swap card also shows a `model` sentence that differs only in its first word.
export type Card = { phrase: Phrase; model?: Phrase };

// A part of the phrase that was typed wrong, and what was typed in its place ("" when it was left out).
export type Slip = { part: number; typed: string };

export type Answer = { kind: "unreadable" } | { kind: "right"; also?: string } | { kind: "wrong"; slips: Slip[] };

const MIN_PATTERN_SIZE = 3;
const SWAPS_PER_PATTERN = 4;

const KANA = /[\p{Script=Hiragana}\p{Script=Katakana}ー]/u;
const KANJI = /\p{Script=Han}/u;

// Other ways of romanising a sound, rewritten to the spelling the phrases use.
const SPELLINGS: [RegExp, string][] = [
  [/sy/g, "sh"],
  [/[tc]y/g, "ch"],
  [/[zj]y/g, "j"],
  [/si/g, "shi"],
  [/ti/g, "chi"],
  [/tu/g, "tsu"],
  [/zi/g, "ji"],
  [/(?<![sc])hu/g, "fu"],
];

// Typed romaji or kana as plain romaji letters, or null when part of it can't be read, like kanji.
function typedRomaji(typed: string): string | null {
  const chars = [...typed.normalize("NFKC").toLowerCase()];
  let romaji = "";
  let doubled = false;
  for (let i = 0; i < chars.length; ) {
    const char = chars[i]!;
    if (KANJI.test(char)) return null;
    if (SOKUON.has(char) || char === LONG_VOWEL || !KANA.test(char)) {
      doubled = SOKUON.has(char);
      if (!KANA.test(char)) romaji += char;
      i += 1;
      continue;
    }
    if (!ALL_CHARS.includes(char)) return null;
    const unit = readings(chars, i, "");
    const sound = unit.romaji[0]!;
    romaji += doubled ? sound[0] + sound : sound;
    doubled = false;
    i += unit.length;
  }
  const letters = romaji.normalize("NFD").replace(/[^a-z]/g, "");
  return letters ? SPELLINGS.reduce((text, [from, to]) => text.replace(from, to), letters) : null;
}

const doubledStart = (sound: string) => (sound.startsWith("ch") ? "[ct]" : sound[0]!);

const lengthens = (vowel: string, sound: string) => vowel !== "" && (sound === vowel || (vowel === "o" && sound === "u"));

// A regular expression source for the ways to romanise some kana, with the second half of a long vowel optional.
function spellingsOf(kana: string): string {
  const chars = [...kana];
  let pattern = "";
  let vowel = "";
  let doubled = false;
  for (let i = 0; i < chars.length; ) {
    const char = chars[i]!;
    if (SOKUON.has(char)) {
      doubled = true;
      i += 1;
      continue;
    }
    const unit = char === LONG_VOWEL ? { length: 1, romaji: [vowel] } : readings(chars, i, "");
    const sound = unit.romaji[0]!;
    i += unit.length;
    if (lengthens(vowel, sound)) {
      pattern += vowel === "o" ? "[ou]?" : `${vowel}?`;
      continue;
    }
    pattern += sound === "n" ? "(?:nn?|m)" : `(?:${unit.romaji.map((r) => (doubled ? doubledStart(r) : "") + r).join("|")})`;
    vowel = VOWELS.includes(sound.at(-1)!) ? sound.at(-1)! : "";
    doubled = false;
  }
  return pattern;
}

const matches = (pattern: string, romaji: string) => new RegExp(`^${pattern}$`).exec(romaji);

// Every way to pick `size` of the numbers from `from` up to `count`.
function picks(count: number, size: number, from = 0): number[][] {
  if (size === 0) return [[]];
  return Array.from({ length: Math.max(count - from, 0) }, (_, i) => from + i).flatMap((first) =>
    picks(count, size - 1, first + 1).map((rest) => [first, ...rest]),
  );
}

// The fewest parts that explain a wrong answer, or none when more than half of the phrase is off.
function findSlips(parts: string[], romaji: string): Slip[] {
  for (let size = 1; size <= parts.length / 2; size++) {
    for (const wrong of picks(parts.length, size)) {
      const match = matches(parts.map((part, i) => (wrong.includes(i) ? "(.*)" : part)).join(""), romaji);
      if (match) return wrong.map((part, i) => ({ part, typed: match[i + 1]! }));
    }
  }
  return [];
}

// Judge a typed answer against the phrase and the others listed as also right, word by word when it's wrong.
export function checkAnswer(phrase: Phrase, typed: string): Answer {
  const romaji = typedRomaji(typed);
  if (romaji === null) return { kind: "unreadable" };
  const parts = phrase.parts.map((part) => spellingsOf(part.text));
  if (matches(parts.join(""), romaji)) return { kind: "right" };
  const also = phrase.also.find((text) => matches(spellingsOf(text), romaji));
  if (also) return { kind: "right", also };
  return { kind: "wrong", slips: findSlips(parts, romaji) };
}

// Up to `size` phrases from the filter to translate, in random order.
export const translateCards = (size: number, filter: PhraseFilter = "all", random = Math.random): Card[] =>
  shuffle(phrasesIn(filter), random)
    .slice(0, size)
    .map((phrase) => ({ phrase }));

// Phrases from the filter that are the same sentence but for the noun they start with, in groups big enough to drill.
function patterns(filter: PhraseFilter): Phrase[][] {
  const groups = new Map<string, Phrase[]>();
  for (const phrase of phrasesIn(filter)) {
    const [first, ...rest] = phrase.parts;
    if (first?.kind !== "noun" || rest.length === 0) continue;
    const pattern = rest.map((part) => part.text).join(" ");
    groups.set(pattern, [...(groups.get(pattern) ?? []), phrase]);
  }
  return [...groups.values()].filter((group) => group.length >= MIN_PATTERN_SIZE);
}

export const canSwap = (filter: PhraseFilter) => patterns(filter).length > 0;

// Up to `size` swap cards, a few in a row per sentence, each one's answer being the next one's model.
export const swapCards = (size: number, filter: PhraseFilter = "all", random = Math.random): Card[] =>
  shuffle(patterns(filter), random)
    .flatMap((group) => {
      const chain = shuffle(group, random).slice(0, SWAPS_PER_PATTERN + 1);
      return chain.slice(1).map((phrase, i) => ({ phrase, model: chain[i]! }));
    })
    .slice(0, size);
