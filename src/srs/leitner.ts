export type Card = { box: number; due: number };

export type Deck = Record<string, Card>;

const MINUTE = 60_000;
export const DAY = 24 * 60 * MINUTE;

// Short enough that nothing goes more than a week unseen: 46 kana take minutes to write, so an extra review costs
// little, while forgetting one costs a lot. For remembering something about a week, the best gap between reviews
// is roughly 20–40% of that week (Cepeda et al. 2008, Psychological Science 19(11)).
export const INTERVALS: Record<number, number> = {
  1: 10 * MINUTE,
  2: DAY,
  3: 2 * DAY,
  4: 4 * DAY,
  5: 7 * DAY,
};

export const MAX_BOX = 5;

// Once something is due, anything due this soon comes along, so cards missed moments apart return together, not one by one.
export const LOOK_AHEAD = 5 * MINUTE;

// Add a freshly learned character to the deck, due for review right away.
export function introduce(deck: Deck, char: string, now: number): Deck {
  if (deck[char]) throw new Error(`"${char}" is already in the deck; use review() to update it`);
  return { ...deck, [char]: { box: 1, due: now } };
}

// Move a due card up a box when remembered (an early one restarts its interval). A forgotten card drops one box and
// comes back after box 1's interval so it is relearned soon; one miss, or one wrong call by the stroke grader,
// doesn't throw away weeks of progress.
export function review(deck: Deck, char: string, remembered: boolean, now: number): Deck {
  const card = deck[char];
  if (!card) throw new Error(`"${char}" is not in the deck; call introduce() first`);
  if (!remembered) {
    const box = Math.max(card.box - 1, 1);
    return { ...deck, [char]: { box, due: now + INTERVALS[1]! } };
  }
  const box = card.due > now + LOOK_AHEAD ? card.box : Math.min(card.box + 1, MAX_BOX);
  return { ...deck, [char]: { box, due: now + INTERVALS[box]! } };
}

// Characters whose review time has arrived, most overdue first, then any that follow within LOOK_AHEAD; none until one is due.
export function dueChars(deck: Deck, now: number): string[] {
  const soon = Object.entries(deck)
    .filter(([, card]) => card.due <= now + LOOK_AHEAD)
    .sort(([, a], [, b]) => a.due - b.due);
  if (!soon[0] || soon[0][1].due > now) return [];
  return soon.map(([char]) => char);
}

// The next character to teach, following lesson order.
export function nextUnlearned(order: string[], deck: Deck): string | undefined {
  return order.find((char) => !deck[char]);
}

