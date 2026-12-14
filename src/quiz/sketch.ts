import { DAY } from "../srs/leitner";

// Ages are counted in days and capped here, so a kana never drawn weighs the same as one left for a month.
const MAX_AGE_DAYS = 30;

// Up to `count` different characters at random, each weighted by 1 + days since it was last drawn.
export function leastRecentPick(
  chars: string[],
  lastDrawn: Record<string, number | null | undefined>,
  count: number,
  now: number,
  random = Math.random,
): string[] {
  const weight = (char: string) => {
    const last = lastDrawn[char];
    return 1 + (last == null ? MAX_AGE_DAYS : Math.min(MAX_AGE_DAYS, (now - last) / DAY));
  };
  return chars
    .map((char) => ({ char, key: Math.log(random()) / weight(char) }))
    .sort((a, b) => b.key - a.key)
    .slice(0, count)
    .map(({ char }) => char);
}
