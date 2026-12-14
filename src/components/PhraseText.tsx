import { useState } from "preact/hooks";
import { linked, PART_KINDS, syllables, words, type Link, type PartKind, type Phrase } from "../quiz/phrases";

type Blank = { index: number; revealed: boolean; state: string };

export type Taps = { parts: number[]; gloss: number[]; tap: (from: "part" | "gloss", index: number) => void };

// Tapping a word or a translation segment highlights it and what it links to; tapping it again, or a new phrase, clears it.
export function useTaps(phrase: Phrase | undefined): Taps {
  const [state, setState] = useState<{ phrase?: Phrase; link: Link }>({ link: null });
  const link = state.phrase === phrase ? state.link : null;
  const tap = (from: "part" | "gloss", index: number) =>
    setState({ phrase, link: link?.from === from && link.index === index ? null : { from, index } });
  return { ...(phrase ? linked(phrase, link) : { parts: [], gloss: [] }), tap };
}

// Props that make an inline element act as a button.
const tappable = (onTap: () => void) => ({
  role: "button" as const,
  tabIndex: 0,
  onClick: onTap,
  onKeyDown: (event: KeyboardEvent) => {
    if (event.key !== "Enter" && event.key !== " ") return;
    event.preventDefault();
    onTap();
  },
});

const wordClass = (kind: PartKind, taps: Taps | undefined, part: number) =>
  `word part-${kind} ${taps ? "tappable" : ""} ${taps?.parts.includes(part) ? "linked" : ""}`;

// The phrase's kana coloured by part kind, with an optional hidden character; lines only break between words.
export function PhraseText({ phrase, blank, taps }: { phrase: Phrase; blank?: Blank; taps?: Taps }) {
  const chars = [...phrase.text];
  return (
    <span lang="ja">
      {words(phrase).map((word, part) => {
        const start = word[0]!.start;
        return (
          <>
            <wbr />
            <span class={wordClass(word[0]!.kind, taps, part)} {...(taps && tappable(() => taps.tap("part", part)))}>
              {chars.slice(start, word[word.length - 1]!.end).map((char, i) =>
                start + i === blank?.index ? <span class={`phrase-blank ${blank.state}`}>{blank.revealed ? char : " "}</span> : char,
              )}
            </span>
          </>
        );
      })}
    </span>
  );
}

// The phrase with each syllable's romaji set under its kana, coloured by part; lines only break between words.
export function PhraseRuby({ phrase, romaji = true, taps }: { phrase: Phrase; romaji?: boolean; taps?: Taps }) {
  const chars = [...phrase.text];
  return (
    <span class="phrase-ruby" lang="ja">
      {words(phrase).map((word, part) => (
        <>
          <wbr />
          <span class={wordClass(word[0]!.kind, taps, part)} {...(taps && tappable(() => taps.tap("part", part)))}>
            {word.map((s) => (
              <ruby>
                {chars.slice(s.start, s.end).join("")}
                {romaji && <rt>{s.romaji}</rt>}
              </ruby>
            ))}
          </span>
        </>
      ))}
    </span>
  );
}

// The translation, with segments that stand for a word tappable and highlighted alongside it.
export function Gloss({ phrase, taps }: { phrase: Phrase; taps: Taps }) {
  return (
    <span>
      {phrase.gloss.map((segment, index) =>
        segment.parts.length ? (
          <span class={`tappable ${taps.gloss.includes(index) ? "linked" : ""}`} {...tappable(() => taps.tap("gloss", index))}>
            {segment.text}
          </span>
        ) : (
          segment.text
        ),
      )}
    </span>
  );
}

const PART_LABELS: Record<PartKind, string> = {
  noun: "noun",
  verb: "verb",
  adjective: "adjective",
  adverb: "adverb",
  particle: "particle",
  copula: "です",
  expression: "set phrase",
};

// A key to what each word colour means.
export function PartLegend() {
  return (
    <p class="part-legend">
      {PART_KINDS.map((kind) => (
        <span class={`part-${kind}`}>{PART_LABELS[kind]}</span>
      ))}
    </p>
  );
}

type RomajiProps = { phrase: Phrase; blank?: number; masked?: boolean; onReveal?: () => void };

// The phrase's romaji, each word in its part's colour; the blank's syllable is highlighted, or masked until tapped.
export function PhraseRomaji({ phrase, blank, masked, onReveal }: RomajiProps) {
  return (
    <span>
      {syllables(phrase).map(({ start, end, romaji, kind, spaceBefore }) => (
        <>
          {spaceBefore && " "}
          {blank === undefined || blank < start || blank >= end ? (
            <span class={`part-${kind}`}>{romaji}</span>
          ) : masked ? (
            <button class="romaji-blank" onClick={onReveal} aria-label="Show the missing sound" title="Show the missing sound">
              ?
            </button>
          ) : (
            <span class="romaji-highlight">{romaji}</span>
          )}
        </>
      ))}
    </span>
  );
}