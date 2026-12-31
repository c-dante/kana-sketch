import hiraganaList from "./hiragana.json" with { type: "json" };
import katakanaList from "./katakana.json" with { type: "json" };
import strokeData from "./strokes.json" with { type: "json" };
import type { Diacritics } from "../stroke/grader";

export type Script = "hiragana" | "katakana";

// `base` is the kana without its ゛ or ゜ (か for が), or the kana itself when it has neither.
export type Kana = { char: string; romaji: string; script: Script; strokes: string[]; base: string };

export const SCRIPTS: Script[] = ["hiragana", "katakana"];

export const SCRIPT_LABELS: Record<Script, string> = { hiragana: "Hiragana", katakana: "Katakana" };

const strokesByChar: Record<string, string[]> = strokeData;

function buildScript(script: Script, list: [string, string][]): Kana[] {
  return list.map(([char, romaji]) => {
    const strokes = strokesByChar[char];
    if (!strokes?.length)
      throw new Error(`No stroke data for "${char}" in src/data/strokes.json; run pnpm strokes to regenerate it`);
    return { char, romaji, script, strokes, base: char.normalize("NFD")[0]! };
  });
}

export const KANA_BY_SCRIPT: Record<Script, Kana[]> = {
  hiragana: buildScript("hiragana", hiraganaList as [string, string][]),
  katakana: buildScript("katakana", katakanaList as [string, string][]),
};

export const ALL_KANA: Kana[] = SCRIPTS.flatMap((script) => KANA_BY_SCRIPT[script]);

export const ALL_CHARS = ALL_KANA.map((k) => k.char);

export const lessonOrder = (script: Script) => KANA_BY_SCRIPT[script].map((k) => k.char);

// A kana and every one after it in its script's order.
export function orderFrom(char: string): string[] {
  const order = lessonOrder(kanaFor(char).script);
  return order.slice(order.indexOf(char));
}

export const hasMarks = (kana: Kana) => kana.base !== kana.char;

export const VOWELS = ["a", "i", "u", "e", "o"] as const;

// Kana in chart order laid out as a gojūon table, one row per consonant and one column per vowel, with null where a row
// has no kana (や _ ゆ _ よ). ん, with no vowel, starts a row of its own.
export function chartCells(kana: Kana[]): (Kana | null)[] {
  const cells: (Kana | null)[] = [];
  let column: number = VOWELS.length;
  for (const k of kana) {
    const vowel = VOWELS.indexOf(k.romaji.at(-1) as (typeof VOWELS)[number]);
    const target = Math.max(vowel, 0);
    if (vowel < 0 || target <= column) while (cells.length % VOWELS.length) cells.push(null);
    while (cells.length % VOWELS.length < target) cells.push(null);
    cells.push(k);
    column = vowel < 0 ? VOWELS.length : target;
  }
  return cells;
}

// Look up a kana by character, failing loudly on unknown input.
export function kanaFor(char: string): Kana {
  const kana = ALL_KANA.find((k) => k.char === char);
  if (!kana) throw new Error(`"${char}" is not a supported kana; add it to src/data/hiragana.json or katakana.json`);
  return kana;
}

const DAKUTEN = "゙";

// Which strokes of a kana are its ゛ or ゜: everything after its base kana's strokes.
export function diacriticsOf(kana: Kana): Diacritics | undefined {
  if (!hasMarks(kana)) return undefined;
  const first = kanaFor(kana.base).strokes.length;
  if (first >= kana.strokes.length)
    throw new Error(`${kana.char} has no strokes beyond ${kana.base}'s; check src/data/strokes.json with pnpm strokes`);
  return { kind: kana.char.normalize("NFD")[1] === DAKUTEN ? "dakuten" : "handakuten", first };
}
