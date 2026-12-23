import { describe, expect, it } from "vitest";
import { replayAttempts, type DrawingExample } from "./examples";

const dot = (x: number) => [{ x, y: 0 }];

const example = (attempts: DrawingExample["attempts"]): DrawingExample => ({
  id: 1,
  char: "あ",
  mode: "trace",
  note: "",
  savedAt: "",
  attempts,
  references: [dot(1), dot(2)],
});

describe("replaying saved attempts", () => {
  it("treats a rejected stroke kept on the pad as in place for the next stroke", () => {
    const replayed = replayAttempts(
      example([
        { expectedStroke: 0, verdict: "shape", points: dot(9), kept: true },
        { expectedStroke: 1, verdict: "ok", points: dot(2) },
      ]),
    );
    expect(replayed[1]!.input.accepted).toEqual([dot(9)]);
  });

  it("leaves out a rejected stroke that was drawn again", () => {
    const replayed = replayAttempts(
      example([
        { expectedStroke: 0, verdict: "shape", points: dot(9) },
        { expectedStroke: 0, verdict: "ok", points: dot(1) },
      ]),
    );
    expect(replayed[1]!.input.accepted).toEqual([]);
  });

  it("takes back the strokes an out-of-order stroke rewound, so the redraw starts from there", () => {
    const replayed = replayAttempts(
      example([
        { expectedStroke: 0, verdict: "ok", points: dot(2) },
        { expectedStroke: 1, verdict: "order", points: dot(1), rewind: 1 },
        { expectedStroke: 0, verdict: "ok", points: dot(1) },
      ]),
    );
    expect(replayed[2]!.input.accepted).toEqual([]);
  });

  it("puts a kept out-of-order stroke back in the place it matches", () => {
    const three = { ...example([]), references: [dot(1), dot(2), dot(3)] };
    const replayed = replayAttempts({
      ...three,
      attempts: [
        { expectedStroke: 0, verdict: "ok", points: dot(2) },
        { expectedStroke: 1, verdict: "order", points: dot(1), rewind: 1, kept: true },
        { expectedStroke: 2, verdict: "ok", points: dot(3) },
      ],
    });
    expect(replayed[2]!.input.accepted).toEqual([dot(1), dot(2)]);
  });
});
