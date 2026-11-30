import { LESSON_ORDER } from "../data/kana";

export const CHOICE_COUNT = 4;

export const CONFUSABLE: string[][] = [
  ["あ", "お", "め", "ぬ"],
  ["い", "り", "こ"],
  ["う", "つ", "ら"],
  ["さ", "ち", "き"],
  ["は", "ほ", "ま", "け"],
  ["ね", "れ", "わ"],
  ["る", "ろ"],
  ["に", "た", "な"],
  ["く", "へ", "し"],
  ["そ", "て", "ん"],
  ["ゆ", "よ"],
  ["み", "む"],
  ["の", "め"],
];

const shuffle = <T>(items: T[], random: () => number) =>
  items
    .map((item) => ({ item, key: random() }))
    .sort((a, b) => a.key - b.key)
    .map(({ item }) => item);

// The answer plus wrong options in shuffled order: lookalikes first, then learned characters, then any.
export function pickChoices(answer: string, learned: string[], random = Math.random): string[] {
  if (!LESSON_ORDER.includes(answer)) throw new Error(`"${answer}" is not a supported hiragana; pass a character from src/data/gojuon.json`);
  const others = (chars: string[]) => shuffle(chars.filter((c) => c !== answer), random);
  const lookalikes = CONFUSABLE.filter((group) => group.includes(answer)).flat();
  const candidates = [...others(lookalikes), ...others(learned), ...others(LESSON_ORDER)];
  const wrong = [...new Set(candidates)].slice(0, CHOICE_COUNT - 1);
  return shuffle([answer, ...wrong], random);
}
