import type { ComponentChildren } from "preact";
import { Gloss, PartLegend, PhraseRuby, useTaps } from "../components/PhraseText";
import { Tabs } from "../components/Tabs";
import { hasMarks, KANA_BY_SCRIPT, kanaFor, type Kana, type Script } from "../data/kana";
import { PAGE_LABELS, PAGES, type Page } from "../pages";
import { PHRASES, type Phrase } from "../quiz/phrases";
import { loadSettings } from "../settings";
import type { Deck } from "../srs/leitner";
import { APP_COMMIT, APP_VERSION } from "../version";

type Props = {
  deck: Deck;
  page: Page;
  onPage: (page: Page) => void;
  next: Kana | undefined;
  onPhrases: () => void;
  due: string[];
  onLearn: () => void;
  onReview: () => void;
  onSketch: (script: Script) => void;
  onFlashcards: (script?: Script) => void;
  onPick: (char: string) => void;
  onStats: () => void;
  onTransfer: () => void;
  onTips: () => void;
  onSettings: () => void;
  onChangelog: () => void;
};

const GRID_SECTIONS: { label: string; keep: (kana: Kana) => boolean }[] = [
  { label: "progress", keep: (kana) => !hasMarks(kana) },
  { label: "diacritics progress", keep: hasMarks },
];

type PageView = { primary: ComponentChildren; body: ComponentChildren; script?: Script };

const inScript = (script: Script) => (char: string) => kanaFor(char).script === script;

// A script page: learn its next kana, unscheduled sketching and flash cards for just this script, and its grid of progress.
function scriptView(script: Script, { deck, next, onLearn, onSketch, onFlashcards, onPick }: Props): PageView {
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
      </>
    ),
    body: GRID_SECTIONS.map(({ label, keep }) => (
      <div key={label} class="grid" aria-label={`${script} ${label}`}>
        {KANA_BY_SCRIPT[script].filter(keep).map((k) => {
          const box = deck[k.char]?.box;
          return (
            <button
              class={`tile ${box ? `box-${box}` : "unlearned"}`}
              onClick={() => onPick(k.char)}
              title={box ? `Sketch ${k.romaji} (box ${box} of 5)` : `Learn ${k.romaji}`}
            >
              <span class="tile-char">{k.char}</span>
              <span class="tile-romaji">{k.romaji}</span>
            </button>
          );
        })}
      </div>
    )),
  };
}

// One phrase and its translation, where tapping a word highlights its match on the other side.
function PhraseRow({ phrase, romaji }: { phrase: Phrase; romaji: boolean }) {
  const taps = useTaps(phrase);
  return (
    <tr>
      <td>
        <PhraseRuby phrase={phrase} romaji={romaji} taps={taps} />
      </td>
      <td class="phrase-table-meaning">
        <Gloss phrase={phrase} taps={taps} />
      </td>
    </tr>
  );
}

// The phrases page: practise phrases, which bring in new kana, and a list of them all with romaji and meaning.
function phrasesView({ onPhrases }: Props): PageView {
  const romaji = loadSettings().romaji !== "hidden";
  return {
    primary: (
      <button class="primary" onClick={onPhrases}>
        Practice phrases
      </button>
    ),
    body: (
      <>
        <table class="phrase-table">
          <tbody>
            {PHRASES.map((phrase) => (
              <PhraseRow phrase={phrase} romaji={romaji} />
            ))}
          </tbody>
        </table>
        <PartLegend />
      </>
    ),
  };
}

// Dashboard: the scheduled review and flash cards for every learned character on top, then the open tab's own learning.
export function Home(props: Props) {
  const { deck, page, onPage, due, onReview, onFlashcards, onStats, onTransfer, onTips, onSettings, onChangelog } = props;
  const hasLearned = Object.keys(deck).length > 0;
  const view = page === "phrases" ? phrasesView(props) : scriptView(page, props);
  return (
    <section class="screen" data-script={view.script}>
      <h1 class="title">Kana Sketch</h1>
      <div class="actions" aria-label="Every learned kana">
        <button class={due.length ? "primary" : ""} onClick={onReview} disabled={due.length === 0}>
          Review · {due.length} due
        </button>
        <button onClick={() => onFlashcards()} disabled={!hasLearned}>
          Flash cards
        </button>
      </div>

      <Tabs options={PAGES} labels={PAGE_LABELS} value={page} onChange={onPage} label="Page" />
      <div class="actions">{view.primary}</div>
      {view.body}

      <nav class="pad-tools">
        <button class="link" onClick={onStats}>
          Stats
        </button>
        <button class="link" onClick={onTransfer}>
          Transfer progress
        </button>
        <button class="link" onClick={onSettings}>
          Settings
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
      </footer>
    </section>
  );
}
