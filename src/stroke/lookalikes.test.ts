import { describe, expect, it } from "vitest";
import { ALL_KANA, kanaFor, type Kana } from "../data/kana";
import type { Point } from "./geometry";
import type { Grader } from "./grader";
import { GRADERS } from "./graders";
import { targetFor } from "./target";

// Judge strokes drawn for `kana` in turn, stopping at the first rejection.
function firstRejection(grader: Grader, strokes: Point[][], kana: Kana) {
  const target = targetFor(kana);
  for (const [i, drawn] of strokes.entries()) {
    const judgement = grader.judge({ ...target, drawn, accepted: strokes.slice(0, i) });
    if (!judgement.ok) return judgement;
  }
  return null;
}

const guide = (kana: Kana) => targetFor(kana).references;

const small = (strokes: Point[][]) => strokes.map((points) => points.map((p) => ({ x: p.x * 0.6 + 5, y: p.y * 0.6 + 5 })));

for (const grader of GRADERS)
  describe(`${grader.name} grader on every kana's own guide`, () => {
    it("accepts it as itself", () => {
      expect(ALL_KANA.filter((kana) => firstRejection(grader, guide(kana), kana)).map((k) => k.char)).toEqual([]);
    });

    it("never accepts it as another kana", { timeout: 30_000 }, () => {
      const confused = ALL_KANA.flatMap((drawn) =>
        ALL_KANA.filter(
          (asked) =>
            asked !== drawn &&
            asked.script === drawn.script &&
            asked.strokes.length === drawn.strokes.length &&
            !firstRejection(grader, guide(drawn), asked),
        ).map((asked) => `${drawn.char} for ${asked.char}`),
      );
      expect(confused).toEqual([]);
    });
  });

describe("structure grader on look-alikes", () => {
  const structure = GRADERS.find((g) => g.id === "structure")!;

  it("accepts every kana drawn small in a corner", () => {
    expect(ALL_KANA.filter((kana) => firstRejection(structure, small(guide(kana)), kana)).map((k) => k.char)).toEqual([]);
  });

  it("names the kana it looks like and takes back every stroke", () => {
    expect(firstRejection(structure, guide(kanaFor("コ")), kanaFor("マ"))).toMatchObject({
      reason: "shape",
      rewind: 1,
      notes: [{ message: expect.stringContaining("looks more like コ") }],
    });
  });

  it("stays quiet when an earlier stroke was wrong but kept, like the bars of ヲ swapped", () => {
    const [top, middle, diagonal] = guide(kanaFor("ヲ")) as [Point[], Point[], Point[]];
    const judgement = structure.judge({ ...targetFor(kanaFor("ヲ")), drawn: diagonal, accepted: [middle, top] });
    expect(judgement.notes.map((n) => n.message).join()).not.toContain("looks more like");
  });
});
