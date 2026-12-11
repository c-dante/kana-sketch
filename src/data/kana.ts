import hiraganaList from "./hiragana.json";
import katakanaList from "./katakana.json";
import strokeData from "./strokes.json";

export type Script = "hiragana" | "katakana";

export type Kana = { char: string; romaji: string; script: Script; strokes: string[] };

export const SCRIPTS: Script[] = ["hiragana", "katakana"];

const strokesByChar: Record<string, string[]> = strokeData;

function buildScript(script: Script, list: [string, string][]): Kana[] {
  return list.map(([char, romaji]) => {
    const strokes = strokesByChar[char];
    if (!strokes?.length)
      throw new Error(`No stroke data for "${char}" in src/data/strokes.json; run pnpm strokes to regenerate it`);
    return { char, romaji, script, strokes };
  });
}

export const KANA_BY_SCRIPT: Record<Script, Kana[]> = {
  hiragana: buildScript("hiragana", hiraganaList as [string, string][]),
  katakana: buildScript("katakana", katakanaList as [string, string][]),
};

export const ALL_KANA: Kana[] = SCRIPTS.flatMap((script) => KANA_BY_SCRIPT[script]);

export const ALL_CHARS = ALL_KANA.map((k) => k.char);

export const lessonOrder = (script: Script) => KANA_BY_SCRIPT[script].map((k) => k.char);

// Look up a kana by character, failing loudly on unknown input.
export function kanaFor(char: string): Kana {
  const kana = ALL_KANA.find((k) => k.char === char);
  if (!kana) throw new Error(`"${char}" is not a supported kana; add it to src/data/hiragana.json or katakana.json`);
  return kana;
}
