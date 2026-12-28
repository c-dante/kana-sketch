import { readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { kanaFor } from "../data/kana";
import type { DrawingExample } from "../examples";
import { distance } from "./geometry";
import { samplePath } from "./sample";

const EXAMPLES_DIR = new URL("../../examples/", import.meta.url);

describe("sampling stroke paths", () => {
  it("lands where the browser's own path sampling did, as saved with each drawing in examples/", () => {
    const strays = readdirSync(EXAMPLES_DIR)
      .filter((file) => file.endsWith(".json"))
      .flatMap((file) => {
        const { char, references } = JSON.parse(readFileSync(new URL(file, EXAMPLES_DIR), "utf8")) as DrawingExample;
        return references.flatMap((saved, stroke) => {
          const points = samplePath(kanaFor(char).strokes[stroke]!);
          return Math.max(...points.map((p, i) => distance(p, saved[i]!))) > 0.2 ? [`${file} stroke ${stroke + 1}`] : [];
        });
      });
    expect(strays).toEqual([]);
  });

  it("reads absolute, relative, straight and smooth commands", () => {
    const end = (d: string) => {
      const { x, y } = samplePath(d).at(-1)!;
      return { x: Math.round(x), y: Math.round(y) };
    };
    expect(end("M10,10L20,10H30V40")).toEqual({ x: 30, y: 40 });
    expect(end("m10,10 5,5h10v-5")).toEqual({ x: 25, y: 10 });
    expect(end("M0,0c5,0,10,5,10,10s5,10,10,10")).toEqual({ x: 20, y: 20 });
  });

  it("names the command it can't read", () => {
    expect(() => samplePath("M0,0A5,5,0,0,1,10,10")).toThrow(/uses "A"/);
  });
});
