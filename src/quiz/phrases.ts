import phraseList from "../data/phrases.json";
import { ALL_CHARS, ALL_KANA, kanaFor } from "../data/kana";
import type { Deck } from "../srs/leitner";
import { shuffle } from "./choices";

export const PART_KINDS = ["noun", "verb", "adjective", "adverb", "particle", "copula", "expression"] as const;

export type PartKind = (typeof PART_KINDS)[number];

// Particles and です join the word before them when it comes to pitch.
const ATTACHED: PartKind[] = ["particle", "copula"];

// A part's accent: for each romaji word, the mora after which the pitch drops (kanjium's numbering), 0 for none.
export type Part = { text: string; romaji: string; kind: PartKind; accents: number[] };

export const CATEGORIES = {
  basics: "basic",
  konbini: "konbini",
  restaurant: "restaurant",
  travel: "travel",
  transit: "transit",
  sightseeing: "sightseeing",
} as const;

export type Category = keyof typeof CATEGORIES;

export type PhraseFilter = Category | "all";

// A stretch of the translation and the indexes of the parts it translates; empty when it stands for nothing in particular.
export type GlossSegment = { text: string; parts: number[] };

// `spoken` is the text handed to the speech engine: particles written as they sound, so は in ふくろはいります isn't read
// as the は of はいります (to enter). `also` lists other kana answers that are right for the same meaning.
export type Phrase = {
  text: string;
  spoken: string;
  romaji: string;
  meaning: string;
  gloss: GlossSegment[];
  parts: Part[];
  categories: Category[];
  also: string[];
};

const PARTICLE_SOUNDS: Record<string, string> = { は: "わ", へ: "え" };

type PhraseEntry = { meaning: string; parts: string[][]; categories?: string[]; also?: string[] };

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

// Accents written as "0" or "2 4", one per romaji word, failing on anything that isn't a whole number.
function parseAccents(text: string, accents: string): number[] {
  if (!accents.trim()) return [];
  const numbers = accents.trim().split(/\s+/).map(Number);
  if (numbers.some((n) => !Number.isInteger(n) || n < 0))
    throw new Error(`"${text}" has accent "${accents}"; write one whole number per romaji word, e.g. "0" or "2 4", in src/data/phrases.json`);
  return numbers;
}

// A phrase from its [kana, romaji, kind, accents] parts, failing on a kind the app doesn't colour or an unknown category.
export function phraseFrom({ meaning, parts, categories = [], also = [] }: PhraseEntry): Phrase {
  const built = parts.map(([text = "", romaji = "", kind = "", accents = ""]) => {
    if (!PART_KINDS.includes(kind as PartKind))
      throw new Error(`"${text}" has unknown part kind "${kind}"; use one of ${PART_KINDS.join(", ")} in src/data/phrases.json`);
    return { text, romaji, kind: kind as PartKind, accents: parseAccents(text, accents) };
  });
  const unknown = categories.find((c) => !(c in CATEGORIES));
  if (unknown) throw new Error(`"${meaning}" has unknown category "${unknown}"; use one of ${Object.keys(CATEGORIES).join(", ")} in src/data/phrases.json`);
  const gloss = parseGloss(meaning, built.length);
  return {
    gloss,
    meaning: gloss.map((s) => s.text).join(""),
    parts: built,
    categories: categories as Category[],
    also,
    text: built.map((p) => p.text).join(""),
    spoken: built.map((p) => (p.kind === "particle" ? (PARTICLE_SOUNDS[p.text] ?? p.text) : p.text)).join(""),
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

export const phrasesIn = (filter: PhraseFilter) => (filter === "all" ? PHRASES : PHRASES.filter((p) => p.categories.includes(filter)));

// Up to `size` phrases from the filter, those with the fewest new kana first, in random order otherwise.
export const phraseQueue = (deck: Deck, size: number, filter: PhraseFilter = "all", random = Math.random) =>
  shuffle(phrasesIn(filter), random)
    .sort((a, b) => newKanaIn(a, deck) - newKanaIn(b, deck))
    .slice(0, size);

// One spoken unit of a phrase: kana at [start, end) of its text and the romaji they read as.
export type Syllable = { start: number; end: number; romaji: string; kind: PartKind; part: number; spaceBefore: boolean };

const SMALL_Y: Record<string, string> = { ゃ: "a", ゅ: "u", ょ: "o", ャ: "a", ュ: "u", ョ: "o" };
const SMALL_VOWEL: Record<string, string> = { ァ: "a", ィ: "i", ゥ: "u", ェ: "e", ォ: "o" };
export const SOKUON = new Set(["っ", "ッ"]);
export const LONG_VOWEL = "ー";
export const VOWELS = "aeiou";
const ALSO_READ: Record<string, string[]> = { は: ["wa"], へ: ["e"], を: ["o"], ヲ: ["o"], ぢ: ["ji"], づ: ["zu"] };

// きゃ from き: drop the i, add y and the small kana's vowel (しゃ, ちゃ and じゃ skip the y).
const contracted = (romaji: string, vowel: string) => {
  const stem = romaji.slice(0, -1);
  return ["sh", "ch", "j"].includes(stem) ? stem + vowel : `${stem}y${vowel}`;
};

// The ways the unit starting at chars[i] can be read, and how many kana it spans.
export function readings(chars: string[], i: number, rest: string): { length: number; romaji: string[] } {
  const char = chars[i]!;
  if (SOKUON.has(char)) return { length: 1, romaji: rest[0] && !VOWELS.includes(rest[0]) ? [rest[0]] : [] };
  if (char === LONG_VOWEL) return { length: 1, romaji: rest[0] && VOWELS.includes(rest[0]) ? [rest[0]] : [] };
  if (!TAUGHT.has(char)) throw new Error(`"${char}" has no romaji rule; add it to src/quiz/phrases.ts or reword the phrase`);
  const plain = [kanaFor(char).romaji, ...(ALSO_READ[char] ?? [])];
  const next = chars[i + 1] ?? "";
  if (SMALL_Y[next]) return { length: 2, romaji: plain.map((r) => contracted(r, SMALL_Y[next]!)) };
  if (SMALL_VOWEL[next]) return { length: 2, romaji: plain.map((r) => (r.slice(0, -1) || "w") + SMALL_VOWEL[next]) };
  return { length: 1, romaji: plain };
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

// Whether the mora at `position` (from 1) of a word is high, given the mora its pitch drops after (0 for none).
const isHigh = (position: number, accent: number) => (accent === 1 ? position === 1 : position > 1 && (accent === 0 || position <= accent));

// The start of every high syllable, by Tokyo pitch rules: each word rises after its first mora unless it drops right
// after it, and particles and です carry on the word before them.
export function highSyllables(phrase: Phrase): Set<number> {
  const all = syllables(phrase);
  const groups: { syllables: Syllable[]; accent: number }[] = [];
  for (const [index, part] of phrase.parts.entries()) {
    const mine = all.filter((s) => s.part === index);
    const romajiWords: Syllable[][] = [];
    for (const [i, s] of mine.entries()) {
      if (i === 0 || s.spaceBefore) romajiWords.push([]);
      romajiWords.at(-1)!.push(s);
    }
    const previous = groups.at(-1);
    if (ATTACHED.includes(part.kind) && previous) {
      const accent = part.accents[0] ?? 0;
      if (previous.accent === 0 && accent > 0) previous.accent = previous.syllables.length + accent;
      previous.syllables.push(...mine);
      continue;
    }
    if (part.accents.length !== romajiWords.length)
      throw new Error(`"${part.text}" needs ${romajiWords.length} accent(s), one per romaji word, but has "${part.accents.join(" ")}"; add them from kanjium in src/data/phrases.json`);
    for (const [i, word] of romajiWords.entries()) {
      const accent = part.accents[i]!;
      if (accent > word.length)
        throw new Error(`"${part.text}" drops after mora ${accent}, but its word has only ${word.length}; fix it in src/data/phrases.json`);
      groups.push({ syllables: word, accent });
    }
  }
  return new Set(groups.flatMap(({ syllables, accent }) => syllables.filter((_, i) => isHigh(i + 1, accent)).map((s) => s.start)));
}

// The phrase's syllables grouped by part, so each word stays whole (おねがいします never splits).
export const words = (phrase: Phrase): Syllable[][] => {
  const all = syllables(phrase);
  return phrase.parts.map((_, index) => all.filter((s) => s.part === index));
};

const CLINGS: ReadonlySet<PartKind> = new Set<PartKind>(["particle", "copula"]);

// Part indices grouped into the pieces a line may break between: particles and です stay with the word before (じんじゃは / どこですか).
export const linePieces = (phrase: Phrase): number[][] =>
  phrase.parts.reduce<number[][]>((pieces, part, index) => {
    const last = pieces.at(-1);
    return last && CLINGS.has(part.kind) ? [...pieces.slice(0, -1), [...last, index]] : [...pieces, [index]];
  }, []);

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
