import { describe, expect, it } from "vitest";
import { kanaFor } from "../data/kana";
import type { Point } from "./geometry";
import { DEFAULT_GRADER } from "./graders";
import { targetFor } from "./target";

const stroke = (...points: [number, number][]): Point[] => points.map(([x, y]) => ({ x, y }));

const judgeLast = (char: string, ...strokes: Point[][]) =>
  DEFAULT_GRADER.judge({ ...targetFor(kanaFor(char)), drawn: strokes.at(-1)!, accepted: strokes.slice(0, -1) });

const messages = (char: string, ...strokes: Point[][]) => judgeLast(char, ...strokes).notes.map((n) => n.message);

const MO_HOOK = stroke([44.8, 15.1], [41, 22.8], [37.1, 35.1], [35.6, 45.1], [36.9, 55.2], [40.1, 63.5], [48.5, 72], [51.4, 73.5], [55.4, 72.9], [60.7, 70.3], [66.2, 66.5], [70.8, 62.6], [79.1, 54.9]);
const MO_TOP = stroke([28.7, 28], [34.7, 27.5], [42.2, 27.2], [51.4, 26.4], [60.1, 26.3]);
const MO_BOTTOM = stroke([22.8, 52.8], [28.4, 52.1], [36, 50.9], [41.6, 49.7], [48.8, 48.9], [56.3, 48.7], [62.3, 49], [65.1, 49.3], [65.2, 48.7]);

const NA_BAR = stroke([22.8, 19.5], [34.7, 19.3], [48, 18.5]);
const NA_SWEEP = stroke([37.3, 9.4], [38.4, 13.5], [39.8, 25.1], [38.5, 33.3], [36.9, 41.7], [34.9, 56.5], [33.4, 62.2], [30.6, 65.9], [27.7, 67.2]);

const RA_TICK = stroke([26.9, 11.3], [32.7, 15.3], [36.2, 17.6], [36.5, 18.5], [36, 19.4], [33.2, 19.7], [27.2, 18.2]);
const RA_BODY = stroke([29.1, 31.7], [29.4, 35.8], [28.8, 43.1], [28, 50.5], [27.2, 53.3], [26.8, 53.4], [27.4, 52.5], [32.1, 50.9], [39.7, 50.2], [46.7, 50.5], [53.3, 54.9], [56.4, 63.4], [54.1, 73.5], [48.3, 81.7], [43.2, 83.9], [35.7, 83.5], [26.4, 82]);

const MA_BEND = stroke([32.5, 26.9], [57, 26.1], [76.3, 24.4], [79.4, 25.3], [78.8, 26.7], [71.4, 32.4], [63.1, 41.1], [53, 55.6], [46.7, 64.5], [40.7, 70], [35.1, 72.5]);
const MA_DOT = stroke([21.2, 71.7], [34.3, 74.2], [38.1, 76.9], [46, 83.6], [52.9, 90.1]);

const N_DOT = stroke([28.4, 31.4], [35.4, 39.3], [42.2, 48.9], [48.3, 56]);
const N_SWEEP = stroke([48.2, 84.3], [59.5, 79.1], [73.4, 70.6], [80.7, 61.9], [85.7, 48.7], [89.7, 39.3], [92, 32.6], [94.2, 28.3]);

describe("drawings learners reported", () => {
  it("accept a plain bottom bar on も, though the guide's starts with a curl", () => {
    expect(judgeLast("も", MO_HOOK, MO_TOP, MO_BOTTOM).ok).toBe(true);
  });

  it("accept the tick of な written as a falling hook or with a long flick", () => {
    const falling = stroke([78.2, 11.9], [78, 14], [77.1, 17.8], [74.7, 22.2], [71.9, 24.1], [69.3, 24.1], [68.7, 22.3]);
    const longFlick = stroke([65.5, 6.6], [70.5, 10], [74.4, 12.8], [75.8, 14], [75.8, 14.7], [73.1, 15.7], [67.4, 15.7], [63.9, 14.7]);
    expect(judgeLast("な", NA_BAR, NA_SWEEP, falling).ok).toBe(true);
    expect(judgeLast("な", NA_BAR, NA_SWEEP, longFlick).ok).toBe(true);
  });

  it("accept a narrow ら, whose corner tells it from う", () => {
    expect(judgeLast("ら", RA_TICK, RA_BODY).ok).toBe(true);
  });

  it("blame the long second part of マ's first stroke, not the dot that meets it where it should", () => {
    expect(messages("マ", MA_BEND)).toContain("The part after the corner is too long next to the part before it.");
    expect(messages("マ", MA_BEND, MA_DOT)).toEqual([]);
  });

  it("ask for the strokes of ン to start one above the other", () => {
    expect(messages("ン", N_DOT, N_SWEEP)).toContain("Line up the start with the start of stroke 1: one straight above the other.");
  });
});
