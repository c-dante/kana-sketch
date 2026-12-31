import type { ComponentChildren } from "preact";
import { useState } from "preact/hooks";
import { highSyllables, linePieces, linked, PART_KINDS, words, type Link, type PartKind, type Phrase, type Syllable } from "../quiz/phrases";

// A hidden character: shown once revealed, with `state` colouring it; its sound stays masked in the romaji until tapped.
export type Blank = { index: number; revealed: boolean; state: string; soundMasked: boolean; onRevealSound: () => void };

export type Taps = { parts: number[]; gloss: number[]; tap: (from: "part" | "gloss", index: number) => void };

// One highlighted word across a list of phrases: tapping a word or translation segment highlights it and what it links
// to, tapping it again clears it, and tapping in another phrase moves the highlight there. A new `card` starts clear.
export function useTaps(card = 0): (phrase: Phrase) => Taps {
  const [state, setState] = useState<{ card: number; phrase?: Phrase; link: Link }>({ card, link: null });
  return (phrase) => {
    const link = state.card === card && state.phrase === phrase ? state.link : null;
    const tap = (from: "part" | "gloss", index: number) =>
      setState({ card, phrase, link: link?.from === from && link.index === index ? null : { from, index } });
    return { ...linked(phrase, link), tap };
  };
}

// Props that make an inline element act as a button.
const tappable = (onTap: () => void) => ({
  role: "button" as const,
  tabIndex: 0,
  onClick: onTap,
  onKeyDown: (event: KeyboardEvent) => {
    if (event.target !== event.currentTarget || (event.key !== "Enter" && event.key !== " ")) return;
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
  const revealSound = (event: Event) => {
    event.stopPropagation();
    blank.onRevealSound();
  };
  if (blank.soundMasked && !blank.revealed)
    return rt(
      <button class="romaji-blank" onClick={revealSound} tabIndex={hidden ? -1 : 0} aria-label="Show the missing sound" title="Show the missing sound">
        ?
      </button>,
    );
  return rt(<span class="romaji-highlight">{syllable.romaji}</span>);
}

type RubyProps = { phrase: Phrase; romaji?: boolean; pitch?: boolean; blank?: Blank; taps?: Taps; class?: string };

// The phrase coloured by part, with each syllable's romaji under its kana, an optional line over high-pitched kana and
// an optional hidden character; lines only break between pieces, so no particle starts one.
export function PhraseRuby({ phrase, romaji = true, pitch = false, blank, taps, class: className = "" }: RubyProps) {
  const chars = [...phrase.text];
  const highs = pitch ? highSyllables(phrase) : new Set<number>();
  const wordSpans = words(phrase).map((word, part) => (
    <span class={wordClass(word[0]!.kind, taps, part)} {...(taps && tappable(() => taps.tap("part", part)))}>
      {word.map((s) => (
        <ruby>
          <span class={highs.has(s.start) ? "pitch-high" : ""}>
            {chars.slice(s.start, s.end).map((char, i) =>
              s.start + i === blank?.index ? <span class={`phrase-blank ${blank.state}`}>{blank.revealed ? char : " "}</span> : char,
            )}
          </span>
          <SyllableRomaji syllable={s} blank={blank} hidden={!romaji} />
        </ruby>
      ))}
    </span>
  ));
  return (
    <span class={`phrase-ruby ${className}`} lang="ja">
      {linePieces(phrase).map((piece) => (
        <>
          <wbr />
          <span class="line-piece">{piece.map((part) => wordSpans[part])}</span>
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
