import type { ComponentChildren } from "preact";
import { useState } from "preact/hooks";
import { Gloss, PartLegend, PhraseRuby, useTaps } from "../components/PhraseText";
import { KanaGrid } from "../components/KanaGrid";
import { SettingsButton } from "../components/SettingsButton";
import { Tabs } from "../components/Tabs";
import { kanaFor, lessonOrder, type Kana, type Script } from "../data/kana";
import { PAGE_LABELS, PAGES, PHRASE_FILTERS, type Page } from "../pages";
import { CATEGORIES, phrasesIn, type Phrase, type PhraseFilter } from "../quiz/phrases";
import { canSwap } from "../quiz/translate";
import { loadSettings } from "../settings";
import { useSpeaker } from "../speech";
import type { Deck } from "../srs/leitner";
import { feedbackEnabled } from "../feedback-client";
import { APP_COMMIT, APP_VERSION } from "../version";

type Props = {
  deck: Deck;
  page: Page;
  onPage: (page: Page) => void;
  next: Kana | undefined;
  filter: PhraseFilter;
  onFilter: (filter: PhraseFilter) => void;
  onPhrases: () => void;
  onTranslate: () => void;
  onSwaps: () => void;
  due: string[];
  onLearn: () => void;
  onReview: () => void;
  onSketch: (script: Script) => void;
  onSketchFrom: (char: string) => void;
  onFlashcards: (script?: Script) => void;
  onPick: (char: string) => void;
  onStats: () => void;
  onTransfer: () => void;
  onTips: () => void;
  onChangelog: () => void;
  onFeedback: () => void;
};

type PageView = { primary: ComponentChildren; body: ComponentChildren; script?: Script };

const inScript = (script: Script) => (char: string) => kanaFor(char).script === script;

// The script page while picking where an ordered sketch starts: its first kana, or any tile in the grid.
function startPickerView(script: Script, { deck, onSketchFrom }: Props, onCancel: () => void): PageView {
  const first = lessonOrder(script)[0]!;
  return {
    script,
    primary: (
      <>
        <button class="primary" onClick={() => onSketchFrom(first)}>
          Start from {first}
        </button>
        <button onClick={onCancel}>Cancel</button>
      </>
    ),
    body: (
      <>
        <p class="hint" role="status">
          Or tap a kana to sketch from there to the end.
        </p>
        <KanaGrid
          script={script}
          onPick={onSketchFrom}
          tile={(k) => ({ class: deck[k.char] ? `box-${deck[k.char]!.box}` : "", title: `Sketch in order from ${k.romaji}` })}
        />
      </>
    ),
  };
}

// A script page: learn its next kana, unscheduled sketching and flash cards for just this script, and its grid of progress.
function scriptView(script: Script, { deck, next, onLearn, onSketch, onFlashcards, onPick }: Props, onSketchInOrder: () => void): PageView {
  const learnedHere = Object.keys(deck).some(inScript(script));
  return {
    script,
    primary: (
      <>
        {next && (
          <button class="primary" onClick={onLearn}>
            Learn {next.char} ({next.romaji})
          </button>
        )}
        <button onClick={() => onSketch(script)} disabled={!learnedHere}>
          Sketch
        </button>
        <button onClick={() => onFlashcards(script)} disabled={!learnedHere}>
          Flash cards
        </button>
        <button onClick={onSketchInOrder}>Sketch in order</button>
      </>
    ),
    body: (
      <KanaGrid
        script={script}
        onPick={onPick}
        tile={(k) => {
          const box = deck[k.char]?.box;
          return box ? { class: `box-${box}`, title: `Sketch ${k.romaji} (box ${box} of 5)` } : { class: "unlearned", title: `Learn ${k.romaji}` };
        }}
      />
    ),
  };
}

// Phrases beside their translations, each with a speak button, where tapping a word highlights its match on the other
// side, one word at a time.
function PhraseTable({ phrases, romaji, pitch }: { phrases: Phrase[]; romaji: boolean; pitch: boolean }) {
  const tapsFor = useTaps();
  const speaker = useSpeaker("Hear the phrase");
  return (
    <table class="phrase-table">
      <tbody>
        {phrases.map((phrase) => {
          const taps = tapsFor(phrase);
          return (
            <tr>
              <td class="phrase-table-speak">
                <button
                  class="icon-button"
                  onClick={() => speaker.press(phrase.spoken)}
                  disabled={speaker.disabled}
                  aria-label={`${speaker.title}: ${phrase.text}`}
                  title={speaker.title}
                >
                  <span aria-hidden="true">{speaker.icon}</span>
                </button>
              </td>
              <td>
                <PhraseRuby phrase={phrase} romaji={romaji} pitch={pitch} taps={taps} />
              </td>
              <td class="phrase-table-meaning">
                <Gloss phrase={phrase} taps={taps} />
              </td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}

const FILTER_LABELS: Record<PhraseFilter, string> = { all: "all", ...CATEGORIES };

// The phrases page: pick a category, fill in its phrases, which bring in new kana, or translate them, and list them
// with romaji and meaning. Swap a word shows on the dev server only.
function phrasesView({ filter, onFilter, onPhrases, onTranslate, onSwaps }: Props): PageView {
  const { romaji, pitch } = loadSettings();
  return {
    primary: (
      <>
        <button class="primary" onClick={onPhrases}>
          Practice {filter === "all" ? "" : `${CATEGORIES[filter]} `}phrases
        </button>
        <button onClick={onTranslate}>Translate</button>
        {import.meta.env.DEV && (
          <button onClick={onSwaps} disabled={!canSwap(filter)}>
            Swap a word (dev)
          </button>
        )}
      </>
    ),
    body: (
      <>
        <div class="chips" role="radiogroup" aria-label="Phrase category">
          {PHRASE_FILTERS.map((option) => (
            <button role="radio" aria-checked={filter === option} class="chip" onClick={() => onFilter(option)}>
              {FILTER_LABELS[option]}
            </button>
          ))}
        </div>
        <PhraseTable phrases={phrasesIn(filter)} romaji={romaji !== "hidden"} pitch={pitch === "shown"} />
        <PartLegend />
      </>
    ),
  };
}

// Dashboard: the scheduled review and flash cards for every learned character on top, then the open tab's own learning.
export function Home(props: Props) {
  const { deck, page, onPage, due, onReview, onFlashcards, onStats, onTransfer, onTips, onChangelog, onFeedback } = props;
  const [pickingStart, setPickingStart] = useState(false);
  const hasLearned = Object.keys(deck).length > 0;
  const openTab = (next: Page) => {
    setPickingStart(false);
    onPage(next);
  };
  const viewOf = (open: Page): PageView => {
    if (open === "phrases") return phrasesView(props);
    if (pickingStart) return startPickerView(open, props, () => setPickingStart(false));
    return scriptView(open, props, () => setPickingStart(true));
  };
  const view = viewOf(page);
  return (
    <section class="screen" data-script={view.script}>
      <header class="home-header">
        <h1 class="title">Kana Sketch</h1>
        <nav class="home-icons">
          {feedbackEnabled && (
            <button class="icon-link" onClick={onFeedback} aria-label="Send feedback" title="Send feedback">
              <span aria-hidden="true">📣</span>
            </button>
          )}
          <SettingsButton />
        </nav>
      </header>
      <div class="actions" aria-label="Every learned kana">
        <button class={due.length ? "primary" : ""} onClick={onReview} disabled={due.length === 0}>
          Review · {due.length} due
        </button>
        <button onClick={() => onFlashcards()} disabled={!hasLearned}>
          Flash cards
        </button>
      </div>

      <Tabs options={PAGES} labels={PAGE_LABELS} value={page} onChange={openTab} label="Page" />
      <div class="actions">{view.primary}</div>
      {view.body}

      <nav class="pad-tools">
        <button class="link" onClick={onStats}>
          Stats
        </button>
        <button class="link" onClick={onTransfer}>
          Transfer progress
        </button>
        {import.meta.env.DEV && (
          <a class="link" href="grader.html">
            Examples
          </a>
        )}
      </nav>

      <footer class="credits">
        <p>
          Version {APP_VERSION} ({APP_COMMIT}) ·{" "}
          <button class="link" onClick={onChangelog}>
            What's new
          </button>
        </p>
        <p>
          Enjoying Kana Sketch?{" "}
          <button class="link" onClick={onTips}>
            Leave a tip
          </button>
        </p>
        <p>
          Stroke data from <a href="https://kanjivg.tagaini.net">KanjiVG</a> by Ulrich Apel, licensed{" "}
          <a href="https://creativecommons.org/licenses/by-sa/3.0/">CC BY-SA 3.0</a>.
        </p>
        <p>
          Pitch accents from <a href="https://github.com/mifunetoshiro/kanjium">Kanjium</a>, licensed{" "}
          <a href="https://creativecommons.org/licenses/by-sa/4.0/">CC BY-SA 4.0</a>.
        </p>
      </footer>
    </section>
  );
}
