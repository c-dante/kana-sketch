import { describe, expect, it } from "vitest";
import { DAY } from "../srs/leitner";
import { leastRecentPick } from "./sketch";

const now = 100 * DAY;

describe("leastRecentPick", () => {
  it("picks `count` different characters, or all of them when there are fewer", () => {
    const last = { あ: now - DAY, い: now - 2 * DAY, う: null, え: now };
    const picked = leastRecentPick(Object.keys(last), last, 3, now);
    expect(new Set(picked).size).toBe(3);
    expect(leastRecentPick(Object.keys(last), last, 10, now).sort()).toEqual(Object.keys(last).sort());
  });

  it("favours characters drawn longest ago, without ruling out recent ones", () => {
    const last = { old: now - 20 * DAY, fresh: now - 60_000, mid: now - 2 * DAY };
    const counts: Record<string, number> = { old: 0, fresh: 0, mid: 0 };
    for (let i = 0; i < 2000; i++) counts[leastRecentPick(Object.keys(last), last, 1, now)[0]!]!++;
    expect(counts.old).toBeGreaterThan(counts.mid!);
    expect(counts.mid).toBeGreaterThan(counts.fresh!);
    expect(counts.fresh).toBeGreaterThan(0);
  });
});
