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

export const shuffle = <T>(items: T[], random: () => number) =>
  items
    .map((item) => ({ item, key: random() }))
    .sort((a, b) => a.key - b.key)
    .map(({ item }) => item);

export const SAME_SOUND: string[][] = [
  ["じ", "ぢ"],
  ["ず", "づ"],
  ["ジ", "ヂ"],
  ["ズ", "ヅ"],
];

// The answer plus wrong options in shuffled order: lookalikes first, then the learned ones of the same kana with or
// without ゛ ゜, then other learned characters, then any. Options come from the answer's script and never sound like it
// (か and カ, or じ and ぢ, would both be right when the card is read aloud).
export function pickChoices(answer: string, learned: string[], random = Math.random, alsoSoundsAlike: string[] = []): string[] {
  const kana = kanaFor(answer);
  const order = lessonOrder(kana.script);
  const soundsAlike = new Set([answer, ...alsoSoundsAlike, ...SAME_SOUND.filter((group) => group.includes(answer)).flat()]);
  const others = (chars: string[]) => shuffle(chars.filter((c) => !soundsAlike.has(c) && order.includes(c)), random);
  const lookalikes = CONFUSABLE.filter((group) => group.includes(answer)).flat();
  const family = learned.filter((c) => order.includes(c) && kanaFor(c).base === kana.base);
  const candidates = [...others(lookalikes), ...others(family), ...others(learned), ...others(order)];
  const wrong = [...new Set(candidates)].slice(0, CHOICE_COUNT - 1);
  return shuffle([answer, ...wrong], random);
}
