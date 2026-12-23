import { ALL_KANA, diacriticsOf, hasMarks, kanaFor, type Kana } from "../data/kana.ts";
import type { LookAlike, Target } from "./grader";
import { samplePath } from "./sample.ts";

const sampled = (kana: Kana) => kana.strokes.map(samplePath);

// Every other kana the base strokes could turn out to be: same script, same number of strokes, no ゛ or ゜.
function lookAlikesOf(kana: Kana): LookAlike[] {
  const base = kanaFor(kana.base);
  return ALL_KANA.filter(
    (k) => k !== base && !hasMarks(k) && k.script === base.script && k.strokes.length === base.strokes.length,
  ).map((k) => ({ char: k.char, references: sampled(k) }));
}

// Everything a grader needs to know about the kana being drawn.
export const targetFor = (kana: Kana): Target => ({
  references: sampled(kana),
  diacritics: diacriticsOf(kana),
  lookAlikes: lookAlikesOf(kana),
});
