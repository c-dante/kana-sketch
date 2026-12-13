import { describe, expect, it } from "vitest";
import { ALL_CHARS, lessonOrder } from "../data/kana";
import type { Profile } from "./profile";
import { decodeProfile, encodeProfile, importCodeFrom } from "./transfer";

const MINUTE = 60_000;
// Byte-mode capacity of the largest QR code at the low error-correction level the app uses, less the import URL.
const QR_CODE_ROOM = 2953 - 100;

async function deflateToCode(value: unknown): Promise<string> {
  const raw = value instanceof Uint8Array ? value : JSON.stringify(value);
  const stream = new Blob([raw as BlobPart]).stream().pipeThrough(new CompressionStream("deflate-raw"));
  const bytes = new Uint8Array(await new Response(stream).arrayBuffer());
  return btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

// A heavily used profile with uneven numbers, as real ones have, so its size isn't flattered by compression.
const fullProfile = (chars = ALL_CHARS): Profile => {
  let seed = 7;
  const upTo = (n: number) => (seed = (seed * 16807) % 2147483647) % n;
  const profile: Profile = { deck: {}, stats: {} };
  for (const char of chars) {
    const drawn = 20 + upTo(200);
    profile.deck[char] = { box: 1 + upTo(5), due: (29_000_000 + upTo(30_000)) * MINUTE };
    profile.stats[char] = {
      drawn,
      clean: upTo(drawn),
      mistakes: { order: upTo(5), direction: upTo(5), position: upTo(10), shape: upTo(40) },
      reviews: upTo(80),
      remembered: upTo(60),
      lastPracticed: (29_000_000 + upTo(30_000)) * MINUTE,
    };
  }
  return profile;
};

describe("profile transfer code", () => {
  it("round-trips a full profile", async () => {
    const profile = fullProfile();
    expect(await decodeProfile(await encodeProfile(profile))).toEqual(profile);
  });

  it("round-trips when the last full review was, including when it is the earliest time in the profile", async () => {
    const profile = { ...fullProfile(), lastFullReview: 28_000_000 * MINUTE };
    expect(await decodeProfile(await encodeProfile(profile))).toEqual(profile);
  });

  it("still reads codes made before the last full review was included", async () => {
    const profile = fullProfile();
    const decoded = await decodeProfile(await encodeProfile(profile));
    expect(decoded.lastFullReview).toBeUndefined();
  });

  it("keeps a profile with every kana learned small enough for one QR code", async () => {
    expect((await encodeProfile(fullProfile())).length).toBeLessThan(QR_CODE_ROOM);
  });

  it("only stores the kana that have been started", async () => {
    const hiraganaOnly = await encodeProfile(fullProfile(lessonOrder("hiragana")));
    expect(hiraganaOnly.length).toBeLessThan((await encodeProfile(fullProfile())).length * 0.6);
  });

  it("still imports version 1 codes, which had one slot per hiragana in lesson order", async () => {
    const hiragana = lessonOrder("hiragana");
    const kana = hiragana.map((_, i) => (i === 1 ? [3, 10, 4, 3, 0, 1, 0, 2, 5, 4, 7] : i === 2 ? [2, 0] : []));
    const decoded = await decodeProfile(await deflateToCode({ v: 1, base: 29_000_000, kana, full: 5 }));
    expect(decoded).toEqual({
      deck: { [hiragana[1]!]: { box: 3, due: 29_000_010 * MINUTE }, [hiragana[2]!]: { box: 2, due: 29_000_000 * MINUTE } },
      stats: {
        [hiragana[1]!]: {
          drawn: 4,
          clean: 3,
          mistakes: { order: 0, direction: 1, position: 0, shape: 2 },
          reviews: 5,
          remembered: 4,
          lastPracticed: 29_000_007 * MINUTE,
        },
      },
      lastFullReview: 29_000_005 * MINUTE,
    });
  });

  it("asks for an app update when a code has kana this app doesn't know", async () => {
    const 猫 = "猫".codePointAt(0)!;
    const code = await deflateToCode(Uint8Array.from([2, 0, 0, 1, (猫 % 128) + 128, (Math.floor(猫 / 128) % 128) + 128, Math.floor(猫 / 16384), 1, 0]));
    await expect(decodeProfile(code)).rejects.toThrow(/"猫".*update the app/);
  });

  it("asks for an app update when a code is a newer version", async () => {
    await expect(decodeProfile(await deflateToCode(Uint8Array.from([3, 0, 0, 0])))).rejects.toThrow(/version 3.*update the app/);
  });

  it("round-trips stats for a character that was never practised", async () => {
    const profile: Profile = {
      deck: { あ: { box: 1, due: 5 * MINUTE } },
      stats: {
        あ: { drawn: 0, clean: 0, mistakes: { order: 0, direction: 0, position: 0, shape: 0 }, reviews: 0, remembered: 0, lastPracticed: null },
      },
    };
    expect(await decodeProfile(await encodeProfile(profile))).toEqual(profile);
  });

  it("rejects a truncated code with a message that says to export again", async () => {
    const code = await encodeProfile(fullProfile());
    await expect(decodeProfile(code.slice(0, 40))).rejects.toThrow(/export it again/);
  });

  it("refuses to export data for characters the app does not know", async () => {
    await expect(encodeProfile({ deck: { X: { box: 1, due: 0 } }, stats: {} })).rejects.toThrow(/"X"/);
  });

  it("round-trips an empty profile", async () => {
    expect(await decodeProfile(await encodeProfile({ deck: {}, stats: {} }))).toEqual({ deck: {}, stats: {} });
  });

  it("pulls the code out of a pasted import URL or accepts a bare code", () => {
    expect(importCodeFrom("http://cachy-box.local:5173/#import=abc_-1")).toBe("abc_-1");
    expect(importCodeFrom("  abc_-1 \n")).toBe("abc_-1");
    expect(importCodeFrom("http://cachy-box.local:5173/")).toBeNull();
  });
});
