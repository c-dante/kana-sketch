import { describe, expect, it } from "vitest";
import { chartCells, hasMarks, KANA_BY_SCRIPT } from "./kana";

const rows = (cells: ReturnType<typeof chartCells>) =>
  Array.from({ length: Math.ceil(cells.length / 5) }, (_, r) =>
    cells
      .slice(r * 5, r * 5 + 5)
      .map((k) => k?.char ?? "_")
      .join(""),
  );

describe("the kana chart", () => {
  it("lines plain hiragana up in vowel columns, with gaps in the y and w rows and ん on its own", () => {
    const chart = rows(chartCells(KANA_BY_SCRIPT.hiragana.filter((k) => !hasMarks(k))));
    expect(chart.slice(0, 3)).toEqual(["あいうえお", "かきくけこ", "さしすせそ"]);
    expect(chart.slice(-4)).toEqual(["や_ゆ_よ", "らりるれろ", "わ___を", "ん"]);
  });

  it("fills every column for the kana with marks", () => {
    expect(rows(chartCells(KANA_BY_SCRIPT.katakana.filter(hasMarks)))).toEqual(["ガギグゲゴ", "ザジズゼゾ", "ダヂヅデド", "バビブベボ", "パピプペポ"]);
  });
});
