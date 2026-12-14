import type { ComponentChildren } from "preact";
import { useState } from "preact/hooks";
import { linked, PART_KINDS, words, type Link, type PartKind, type Phrase, type Syllable } from "../quiz/phrases";

// A hidden character: shown once revealed, with `state` colouring it; its sound stays masked in the romaji until tapped.
export type Blank = { index: number; revealed: boolean; state: string; soundMasked: boolean; onRevealSound: () => void };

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

const holdsBlank = (s: Syllable, blank: Blank | undefined): blank is Blank => !!blank && s.start <= blank.index && blank.index < s.end;

// A syllable's romaji (the blank's highlighted, or a ? to tap while masked); hidden romaji keeps its space so showing it doesn't shift the page.
function SyllableRomaji({ syllable, blank, hidden }: { syllable: Syllable; blank?: Blank; hidden: boolean }) {
  const rt = (content: ComponentChildren) => <rt class={hidden ? "romaji-hidden" : ""}>{content}</rt>;
  if (!holdsBlank(syllable, blank)) return rt(syllable.romaji);
  if (blank.soundMasked && !blank.revealed)
    return rt(
      <button class="romaji-blank" onClick={blank.onRevealSound} tabIndex={hidden ? -1 : 0} aria-label="Show the missing sound" title="Show the missing sound">
        ?
      </button>,
    );
  return rt(<span class="romaji-highlight">{syllable.romaji}</span>);
}

type RubyProps = { phrase: Phrase; romaji?: boolean; blank?: Blank; taps?: Taps; class?: string };

// The phrase coloured by part, with each syllable's romaji under its kana and an optional hidden character; lines only break between words.
export function PhraseRuby({ phrase, romaji = true, blank, taps, class: className = "" }: RubyProps) {
  const chars = [...phrase.text];
  return (
    <span class={`phrase-ruby ${className}`} lang="ja">
      {words(phrase).map((word, part) => (
        <>
          <wbr />
          <span class={wordClass(word[0]!.kind, taps, part)} {...(taps && tappable(() => taps.tap("part", part)))}>
            {word.map((s) => (
              <ruby>
                {chars.slice(s.start, s.end).map((char, i) =>
                  s.start + i === blank?.index ? <span class={`phrase-blank ${blank.state}`}>{blank.revealed ? char : " "}</span> : char,
                )}
                <SyllableRomaji syllable={s} blank={blank} hidden={!romaji} />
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
