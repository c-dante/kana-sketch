import { ALL_CHARS, lessonOrder } from "../data/kana";
import { MAX_BOX, type Card } from "../srs/leitner";
import type { CharStats } from "../stats/stats";
import type { Profile } from "./profile";

const VERSION = 2;
const MINUTE = 60_000;
const IMPORT_PREFIX = "#import=";
const DAMAGED = "This transfer code is damaged or incomplete; export it again";

const NO_CARD = 0;
const NEVER = -1;
const JSON_START = "{".charCodeAt(0);
const HAS_STATS = 8;

type PackedCard = [box: number, dueOffset: number];
type PackedStats = [
  drawn: number,
  clean: number,
  order: number,
  direction: number,
  position: number,
  shape: number,
  reviews: number,
  remembered: number,
  lastPracticedOffset: number,
];
type PackedEntry = [] | PackedCard | [...PackedCard, ...PackedStats];
// Version 1 was JSON with one slot per hiragana in lesson order. Version 2 is bytes holding only started kana, keyed by
// code point, so new kana don't change existing codes. full is when "Review all" last finished, in minutes after base.
type PackedV1 = { v: 1; base: number; kana: PackedEntry[]; full?: number };
type PackedV2 = { v: 2; base: number; kana: Record<string, PackedEntry>; full?: number };
type Packed = PackedV1 | PackedV2;

// Unsigned integers, 7 bits per byte, low bits first.
function writeUint(bytes: number[], value: number) {
  if (!isCount(value)) throw new Error(`Can't pack ${value} into a transfer code; it must be a whole number of at least 0`);
  let rest = value;
  do {
    const low = rest % 128;
    rest = Math.floor(rest / 128);
    bytes.push(rest > 0 ? low + 128 : low);
  } while (rest > 0);
}

function uintReader(bytes: Uint8Array, start: number) {
  let at = start;
  return {
    next(): number {
      let value = 0;
      for (let scale = 1; scale <= 2 ** 49; scale *= 128) {
        const byte = bytes[at++];
        if (byte === undefined) throw new Error(DAMAGED);
        value += (byte % 128) * scale;
        if (byte < 128) return value;
      }
      throw new Error(DAMAGED);
    },
    done: () => at === bytes.length,
  };
}

// Version, base, full + 1 (0 for never), kana count, then per kana in code point order: the gap from the previous code
// point, box plus HAS_STATS, the due offset when boxed, and the stats with last practised + 1 (0 for never).
function toBytes({ base, kana, full }: PackedV2): Uint8Array {
  const bytes = [VERSION];
  const entries = Object.entries(kana).sort(([a], [b]) => a.codePointAt(0)! - b.codePointAt(0)!);
  [base, full === undefined ? 0 : full + 1, entries.length].forEach((n) => writeUint(bytes, n));
  let previous = 0;
  for (const [char, entry] of entries) {
    const [box = NO_CARD, due = 0, ...stats] = entry;
    writeUint(bytes, char.codePointAt(0)! - previous);
    previous = char.codePointAt(0)!;
    writeUint(bytes, box + (stats.length > 0 ? HAS_STATS : 0));
    if (box !== NO_CARD) writeUint(bytes, due);
    stats.forEach((n, i) => writeUint(bytes, i === stats.length - 1 ? n + 1 : n));
  }
  return Uint8Array.from(bytes);
}

function fromBytes(bytes: Uint8Array): PackedV2 {
  const read = uintReader(bytes, 1);
  const [base, full, count] = [read.next(), read.next(), read.next()];
  const kana: Record<string, PackedEntry> = {};
  let codePoint = 0;
  for (let i = 0; i < count; i++) {
    codePoint += read.next();
    if (codePoint > 0x10ffff) throw new Error(DAMAGED);
    const flags = read.next();
    const box = flags % HAS_STATS;
    if (flags >= HAS_STATS * 2) throw new Error(DAMAGED);
    const card: PackedCard = [box, box === NO_CARD ? 0 : read.next()];
    if (flags < HAS_STATS) kana[String.fromCodePoint(codePoint)] = card;
    else {
      const stats = Array.from({ length: 9 }, () => read.next());
      stats[8] = stats[8]! - 1;
      kana[String.fromCodePoint(codePoint)] = [...card, ...(stats as PackedStats)];
    }
  }
  if (!read.done()) throw new Error(DAMAGED);
  return { v: VERSION, base, kana, ...(full > 0 ? { full: full - 1 } : {}) };
}

async function pipeBytes(bytes: Uint8Array, transform: CompressionStream | DecompressionStream): Promise<Uint8Array> {
  const stream = new Blob([bytes as BlobPart]).stream().pipeThrough(transform);
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

const toBase64Url = (bytes: Uint8Array) =>
  btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");

const fromBase64Url = (code: string) =>
  Uint8Array.from(atob(code.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));

const toMinute = (ms: number) => Math.round(ms / MINUTE);

function startedChars(profile: Profile): string[] {
  const started = new Set([...Object.keys(profile.deck), ...Object.keys(profile.stats)]);
  for (const char of started)
    if (!ALL_CHARS.includes(char)) throw new Error(`Profile contains "${char}", which is not a supported kana`);
  return ALL_CHARS.filter((char) => started.has(char));
}

function packEntry(profile: Profile, char: string, base: number): PackedEntry {
  const card = profile.deck[char];
  const st = profile.stats[char];
  const packedCard: PackedCard = card ? [card.box, toMinute(card.due) - base] : [NO_CARD, 0];
  if (!st) return packedCard;
  const { order, direction, position, shape } = st.mistakes;
  const last = st.lastPracticed === null ? NEVER : toMinute(st.lastPracticed) - base;
  return [...packedCard, st.drawn, st.clean, order, direction, position, shape, st.reviews, st.remembered, last];
}

function pack(profile: Profile): PackedV2 {
  const chars = startedChars(profile);
  const times = [
    ...Object.values(profile.deck).map((c) => toMinute(c.due)),
    ...Object.values(profile.stats).flatMap((s) => (s.lastPracticed === null ? [] : [toMinute(s.lastPracticed)])),
    ...(profile.lastFullReview === undefined ? [] : [toMinute(profile.lastFullReview)]),
  ];
  const base = times.length ? Math.min(...times) : 0;

  const kana = Object.fromEntries(chars.map((char) => [char, packEntry(profile, char, base)]));
  const packed: PackedV2 = { v: VERSION, base, kana };
  if (profile.lastFullReview !== undefined) packed.full = toMinute(profile.lastFullReview) - base;
  return packed;
}

const isCount = (n: unknown): n is number => Number.isInteger(n) && (n as number) >= 0;

function unpackCard([box, dueOffset]: PackedCard, base: number): Card | undefined {
  if (box === NO_CARD) return undefined;
  if (box < 1 || box > MAX_BOX) throw new Error(DAMAGED);
  return { box, due: (base + dueOffset) * MINUTE };
}

function unpackStats(values: PackedStats, base: number): CharStats {
  const [drawn, clean, order, direction, position, shape, reviews, remembered, last] = values;
  if (![drawn, clean, order, direction, position, shape, reviews, remembered].every(isCount)) throw new Error(DAMAGED);
  if (last !== NEVER && !isCount(last)) throw new Error(DAMAGED);
  return {
    drawn,
    clean,
    mistakes: { order, direction, position, shape },
    reviews,
    remembered,
    lastPracticed: last === NEVER ? null : (base + last) * MINUTE,
  };
}

// Compress a profile into a URL-safe code for QR codes and copy/paste.
export async function encodeProfile(profile: Profile): Promise<string> {
  return toBase64Url(await pipeBytes(toBytes(pack(profile)), new CompressionStream("deflate-raw")));
}

// Reverse encodeProfile, rejecting anything that is not a valid profile.
export async function decodeProfile(code: string): Promise<Profile> {
  let bytes: Uint8Array;
  try {
    bytes = await pipeBytes(fromBase64Url(code), new DecompressionStream("deflate-raw"));
  } catch {
    throw new Error(DAMAGED);
  }
  if (bytes.length === 0) throw new Error(DAMAGED);
  const packed = bytes[0] === JSON_START ? parseJson(bytes) : bytes[0] === VERSION ? fromBytes(bytes) : null;
  const version: unknown = packed ? packed.v : bytes[0];
  if (!packed || (version !== 1 && version !== VERSION))
    throw new Error(`Unsupported transfer code version ${version}; update the app on this device`);
  if (!isCount(packed.base)) throw new Error(DAMAGED);
  if (packed.full !== undefined && !isCount(packed.full)) throw new Error(DAMAGED);

  const profile: Profile = { deck: {}, stats: {} };
  if (packed.full !== undefined) profile.lastFullReview = (packed.base + packed.full) * MINUTE;
  for (const [char, entry] of entriesOf(packed)) unpackEntry(profile, char, entry, packed.base);
  return profile;
}

function parseJson(bytes: Uint8Array): Packed {
  try {
    return JSON.parse(new TextDecoder().decode(bytes));
  } catch {
    throw new Error(DAMAGED);
  }
}

function entriesOf(packed: Packed): [string, PackedEntry][] {
  if (packed.v === 1) {
    const hiragana = lessonOrder("hiragana");
    if (!Array.isArray(packed.kana) || packed.kana.length !== hiragana.length) throw new Error(DAMAGED);
    return packed.kana.map((entry, i) => [hiragana[i]!, entry]);
  }
  if (typeof packed.kana !== "object" || packed.kana === null || Array.isArray(packed.kana)) throw new Error(DAMAGED);
  const entries = Object.entries(packed.kana);
  const unknown = entries.find(([char]) => !ALL_CHARS.includes(char));
  if (unknown) throw new Error(`This code has progress for "${unknown[0]}", which this app doesn't know; update the app on this device`);
  return entries;
}

function unpackEntry(profile: Profile, char: string, entry: PackedEntry, base: number) {
  if (!Array.isArray(entry) || ![0, 2, 11].includes(entry.length) || !entry.every(Number.isInteger)) throw new Error(DAMAGED);
  if (entry.length === 0) return;
  const card = unpackCard(entry.slice(0, 2) as PackedCard, base);
  if (card) profile.deck[char] = card;
  if (entry.length === 11) profile.stats[char] = unpackStats(entry.slice(2) as PackedStats, base);
}

// Link that opens the app at this origin and offers to import the code.
export const importUrl = (code: string) => `${location.origin}${location.pathname}${IMPORT_PREFIX}${code}`;

// Extract a transfer code from a pasted import link or bare code.
export function importCodeFrom(text: string): string | null {
  const trimmed = text.trim();
  const at = trimmed.indexOf(IMPORT_PREFIX);
  if (at >= 0) return trimmed.slice(at + IMPORT_PREFIX.length) || null;
  return /^[A-Za-z0-9_-]+$/.test(trimmed) ? trimmed : null;
}
