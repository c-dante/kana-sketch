import { kanaFor, lessonOrder } from "../data/kana";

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
  ["シ", "ツ", "ソ", "ン"],
  ["ク", "タ", "ケ", "ワ"],
  ["ウ", "ワ", "フ", "ラ"],
  ["コ", "ロ", "ユ", "ヨ"],
  ["ス", "ヌ", "マ", "ヲ"],
  ["チ", "テ", "ナ", "モ"],
  ["ノ", "メ", "ン"],
  ["ア", "マ", "ヤ"],
  ["セ", "サ", "ヤ"],
  ["ル", "レ", "ハ"],
  ["エ", "ニ", "ユ"],
  ["キ", "モ", "チ"],
];

const shuffle = <T>(items: T[], random: () => number) =>
  items
    .map((item) => ({ item, key: random() }))
    .sort((a, b) => a.key - b.key)
    .map(({ item }) => item);

// The answer plus wrong options in shuffled order: lookalikes first, then learned characters, then any. Options all
// come from the answer's script, so no two share a sound (か and カ would both be right on a heard card).
export function pickChoices(answer: string, learned: string[], random = Math.random): string[] {
  const order = lessonOrder(kanaFor(answer).script);
  const others = (chars: string[]) => shuffle(chars.filter((c) => c !== answer && order.includes(c)), random);
  const lookalikes = CONFUSABLE.filter((group) => group.includes(answer)).flat();
  const candidates = [...others(lookalikes), ...others(learned), ...others(order)];
  const wrong = [...new Set(candidates)].slice(0, CHOICE_COUNT - 1);
  return shuffle([answer, ...wrong], random);
}
