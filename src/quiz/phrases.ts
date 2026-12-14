import phraseList from "../data/phrases.json";
import { ALL_CHARS, ALL_KANA, kanaFor } from "../data/kana";
import type { Deck } from "../srs/leitner";
import { shuffle } from "./choices";

export const PART_KINDS = ["noun", "verb", "adjective", "adverb", "particle", "copula", "expression"] as const;

export type PartKind = (typeof PART_KINDS)[number];

export type Part = { text: string; romaji: string; kind: PartKind };

// A stretch of the translation and the indexes of the parts it translates; empty when it stands for nothing in particular.
export type GlossSegment = { text: string; parts: number[] };

export type Phrase = { text: string; romaji: string; meaning: string; gloss: GlossSegment[]; parts: Part[] };

type PhraseEntry = { meaning: string; parts: string[][] };

const LINK = /\[([^\]|]+)\|([\d,]+)\]/g;

// Split a meaning like "[This one|0], [please|2]" into segments linked to parts, failing on a link to a missing part.
function parseGloss(meaning: string, partCount: number): GlossSegment[] {
  const segments: GlossSegment[] = [];
  let last = 0;
  for (const match of meaning.matchAll(LINK)) {
    if (match.index > last) segments.push({ text: meaning.slice(last, match.index), parts: [] });
    const parts = match[2]!.split(",").map(Number);
    const missing = parts.find((p) => p >= partCount);
    if (missing !== undefined)
      throw new Error(`"${meaning}" links "${match[1]}" to part ${missing}, but there are only ${partCount}; fix it in src/data/phrases.json`);
    segments.push({ text: match[1]!, parts });
    last = match.index + match[0].length;
  }
  if (last < meaning.length) segments.push({ text: meaning.slice(last), parts: [] });
  return segments;
}

// A phrase from its [kana, romaji, kind] parts, failing on a kind the app doesn't colour.
export function phraseFrom({ meaning, parts }: PhraseEntry): Phrase {
  const built = parts.map(([text = "", romaji = "", kind = ""]) => {
    if (!PART_KINDS.includes(kind as PartKind))
      throw new Error(`"${text}" has unknown part kind "${kind}"; use one of ${PART_KINDS.join(", ")} in src/data/phrases.json`);
    return { text, romaji, kind: kind as PartKind };
  });
  const gloss = parseGloss(meaning, built.length);
  return {
    gloss,
    meaning: gloss.map((s) => s.text).join(""),
    parts: built,
    text: built.map((p) => p.text).join(""),
    romaji: built.map((p) => p.romaji).join(" "),
  };
}

// What the learner tapped: a part of the phrase, or a segment of its translation.
export type Link = { from: "part" | "gloss"; index: number } | null;

// The parts and translation segments to highlight for a tap.
export function linked(phrase: Phrase, link: Link): { parts: number[]; gloss: number[] } {
  if (!link) return { parts: [], gloss: [] };
  if (link.from === "gloss") return { parts: phrase.gloss[link.index]?.parts ?? [], gloss: [link.index] };
  const gloss = phrase.gloss.flatMap((s, i) => (s.parts.includes(link.index) ? [i] : []));
  return { parts: [link.index], gloss };
}

export const PHRASES: Phrase[] = phraseList.map(phraseFrom);

const TAUGHT = new Set(ALL_CHARS);

// The phrase's kana that the app teaches; ー and small kana aren't taught yet and are always shown.
export const kanaIn = (phrase: Phrase) => [...new Set([...phrase.text].filter((c) => TAUGHT.has(c)))];

const newKanaIn = (phrase: Phrase, deck: Deck) => kanaIn(phrase).filter((c) => !deck[c]).length;

// Up to `size` phrases, those with the fewest new kana first, in random order otherwise.
export const phraseQueue = (deck: Deck, size: number, random = Math.random) =>
  shuffle(PHRASES, random)
    .sort((a, b) => newKanaIn(a, deck) - newKanaIn(b, deck))
    .slice(0, size);

// One spoken unit of a phrase: kana at [start, end) of its text and the romaji they read as.
export type Syllable = { start: number; end: number; romaji: string; kind: PartKind; part: number; spaceBefore: boolean };

const SMALL_Y: Record<string, string> = { ゃ: "a", ゅ: "u", ょ: "o", ャ: "a", ュ: "u", ョ: "o" };
const SOKUON = new Set(["っ", "ッ"]);
const LONG_VOWEL = "ー";
const VOWELS = "aeiou";
const ALSO_READ: Record<string, string[]> = { は: ["wa"], へ: ["e"], を: ["o"], ヲ: ["o"], ぢ: ["ji"], づ: ["zu"] };

// きゃ from き: drop the i, add y and the small kana's vowel (しゃ, ちゃ and じゃ skip the y).
const contracted = (romaji: string, vowel: string) => {
  const stem = romaji.slice(0, -1);
  return ["sh", "ch", "j"].includes(stem) ? stem + vowel : `${stem}y${vowel}`;
};

// The ways the unit starting at chars[i] can be read, and how many kana it spans.
function readings(chars: string[], i: number, rest: string): { length: number; romaji: string[] } {
  const char = chars[i]!;
  if (SOKUON.has(char)) return { length: 1, romaji: rest[0] && !VOWELS.includes(rest[0]) ? [rest[0]] : [] };
  if (char === LONG_VOWEL) return { length: 1, romaji: rest[0] && VOWELS.includes(rest[0]) ? [rest[0]] : [] };
  if (!TAUGHT.has(char)) throw new Error(`"${char}" has no romaji rule; add it to src/quiz/phrases.ts or reword the phrase`);
  const plain = [kanaFor(char).romaji, ...(ALSO_READ[char] ?? [])];
  const vowel = SMALL_Y[chars[i + 1] ?? ""];
  return vowel ? { length: 2, romaji: plain.map((r) => contracted(r, vowel)) } : { length: 1, romaji: plain };
}

// Split a phrase into syllables by lining its romaji up with its kana, failing on data that doesn't line up.
export function syllables(phrase: Phrase): Syllable[] {
  const result: Syllable[] = [];
  let offset = 0;
  for (const [partIndex, part] of phrase.parts.entries()) {
    const chars = [...part.text];
    let rest = part.romaji;
    let spaceBefore = result.length > 0;
    for (let i = 0; i < chars.length; ) {
      const trimmed = rest.trimStart();
      spaceBefore ||= trimmed !== rest;
      rest = trimmed;
      const { length, romaji } = readings(chars, i, rest);
      const match = romaji.find((r) => rest.startsWith(r));
      if (!match)
        throw new Error(`"${phrase.text}": romaji "${part.romaji}" doesn't line up with "${part.text}" at "${chars[i]}"; fix it in src/data/phrases.json`);
      result.push({ start: offset + i, end: offset + i + length, romaji: match, kind: part.kind, part: partIndex, spaceBefore });
      rest = rest.slice(match.length);
      spaceBefore = false;
      i += length;
    }
    if (rest.trim())
      throw new Error(`"${phrase.text}": romaji "${part.romaji}" has "${rest}" left over after "${part.text}"; fix it in src/data/phrases.json`);
    offset += chars.length;
  }
  return result;
}

// The phrase's syllables grouped by part, so each word stays whole (おねがいします never splits).
export const words = (phrase: Phrase): Syllable[][] => {
  const all = syllables(phrase);
  return phrase.parts.map((_, index) => all.filter((s) => s.part === index));
};

// How the kana at `index` is read in this phrase, whether that's an irregular reading (は as "wa"), and the other kana usually read that way.
export function spokenAs(phrase: Phrase, index: number) {
  const syllable = syllables(phrase).find((s) => s.start <= index && index < s.end);
  if (!syllable) throw new Error(`"${phrase.text}" has no syllable at ${index}; pass the index of a taught kana`);
  const char = [...phrase.text][index]!;
  return {
    romaji: syllable.romaji,
    irregular: (ALSO_READ[char] ?? []).includes(syllable.romaji),
    soundsAlike: ALL_KANA.filter((k) => k.romaji === syllable.romaji && k.char !== char).map((k) => k.char),
  };
}

// Whether to show the blank's sound in the romaji unasked: its kana is newly learned, or this phrase was missed earlier in the session.
export const needsHint = (box: number, missedBefore: boolean) => missedBefore || box <= 1;

// Position of the kana to hide: the phrase's least-known one, a new kana before any learned one, ties broken at random.
export function blankIndex(phrase: Phrase, deck: Deck, random = Math.random): number {
  const candidates = [...phrase.text].flatMap((char, index) => (TAUGHT.has(char) ? [{ index, box: deck[char]?.box ?? 0 }] : []));
  if (candidates.length === 0) throw new Error(`"${phrase.text}" has no taught kana to hide; reword it in src/data/phrases.json`);
  const lowest = Math.min(...candidates.map((c) => c.box));
  const weakest = candidates.filter((c) => c.box === lowest);
  return weakest[Math.floor(random() * weakest.length)]!.index;
}
