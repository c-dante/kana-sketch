export type Card = { box: number; due: number };

export type Deck = Record<string, Card>;

const MINUTE = 60_000;
export const DAY = 24 * 60 * MINUTE;

export const INTERVALS: Record<number, number> = {
  1: 10 * MINUTE,
  2: DAY,
  3: 3 * DAY,
  4: 7 * DAY,
  5: 21 * DAY,
};

export const MAX_BOX = 5;

// Add a freshly learned character to the deck, due for review right away.
export function introduce(deck: Deck, char: string, now: number): Deck {
  if (deck[char]) throw new Error(`"${char}" is already in the deck; use review() to update it`);
  return { ...deck, [char]: { box: 1, due: now } };
}

// Move a due card up a box when remembered (an early one restarts its interval); any card back to box 1 when forgotten.
export function review(deck: Deck, char: string, remembered: boolean, now: number): Deck {
  const card = deck[char];
  if (!card) throw new Error(`"${char}" is not in the deck; call introduce() first`);
  const box = !remembered ? 1 : card.due > now ? card.box : Math.min(card.box + 1, MAX_BOX);
  return { ...deck, [char]: { box, due: now + INTERVALS[box]! } };
}

// Characters whose review time has arrived, most overdue first.
export function dueChars(deck: Deck, now: number): string[] {
  return Object.entries(deck)
    .filter(([, card]) => card.due <= now)
    .sort(([, a], [, b]) => a.due - b.due)
    .map(([char]) => char);
}

// The next character to teach, following lesson order.
export function nextUnlearned(order: string[], deck: Deck): string | undefined {
  return order.find((char) => !deck[char]);
}

// How far through its interval a card is since it was last reviewed: 1 means due now, above 1 overdue.
export function staleness(card: Card, now: number): number {
  const interval = INTERVALS[card.box];
  if (!interval) throw new Error(`Card box ${card.box} has no interval; boxes run 1 to ${MAX_BOX}`);
  return (now - (card.due - interval)) / interval;
}

// Up to `count` learned characters for unscheduled practice, stalest first, in shuffled order.
export function practicePick(deck: Deck, count: number, now: number, random = Math.random): string[] {
  const stalest = Object.entries(deck)
    .sort(([, a], [, b]) => staleness(b, now) - staleness(a, now))
    .slice(0, count)
    .map(([char]) => char);
  return stalest
    .map((char) => ({ char, key: random() }))
    .sort((a, b) => a.key - b.key)
    .map(({ char }) => char);
}
