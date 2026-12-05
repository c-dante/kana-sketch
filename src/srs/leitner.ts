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
  const box = card.due > now ? card.box : Math.min(card.box + 1, MAX_BOX);
  return { ...deck, [char]: { box, due: now + INTERVALS[box]! } };
}

// How often the app suggests writing every learned character in one session.
export const FULL_REVIEW_EVERY = 7 * DAY;

// Every learned character, in shuffled order, for a session that goes through the whole deck.
export function allChars(deck: Deck, random = Math.random): string[] {
  return shuffle(Object.keys(deck), random);
}

export const fullReviewSuggested = (lastFullReview: number | undefined, now: number) =>
  lastFullReview === undefined || now - lastFullReview >= FULL_REVIEW_EVERY;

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
  // A just-forgotten card is due after box 1's interval whatever its box, so it reads as staler than it is; that's
  // fine, as it is one worth practising anyway.
  return (now - (card.due - interval)) / interval;
}

// Characters in this box or above count as well known; practice always saves a share of its slots for them.
export const WELL_KNOWN_BOX = 4;
export const WELL_KNOWN_SHARE = 0.3;

// Up to `count` learned characters for unscheduled practice, in shuffled order. Most slots go to the stalest
// characters; about WELL_KNOWN_SHARE of them go to a random sample of well-known ones, which would otherwise
// never be stale enough to make the cut. Slots the well-known pool can't fill go to the stalest.
export function practicePick(deck: Deck, count: number, now: number, random = Math.random): string[] {
  const stalestFirst = Object.keys(deck).sort((a, b) => staleness(deck[b]!, now) - staleness(deck[a]!, now));
  const wellKnown = stalestFirst.filter((char) => deck[char]!.box >= WELL_KNOWN_BOX);
  const sampled = shuffle(wellKnown, random).slice(0, Math.round(count * WELL_KNOWN_SHARE));
  const stalest = stalestFirst.filter((char) => !sampled.includes(char)).slice(0, count - sampled.length);
  return shuffle([...stalest, ...sampled], random);
}

function shuffle<T>(items: T[], random: () => number): T[] {
  return items
    .map((item) => ({ item, key: random() }))
    .sort((a, b) => a.key - b.key)
    .map(({ item }) => item);
}
