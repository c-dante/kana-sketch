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

export const hasMarks = (kana: Kana) => kana.base !== kana.char;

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
