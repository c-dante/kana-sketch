import { Tabs } from "../components/Tabs";
import { hasMarks, KANA_BY_SCRIPT, SCRIPT_LABELS, SCRIPTS, type Kana, type Script } from "../data/kana";
import type { Deck } from "../srs/leitner";
import { APP_COMMIT, APP_VERSION } from "../version";
import type { FlashcardMode } from "./Flashcards";

type Props = {
  deck: Deck;
  script: Script;
  onScript: (script: Script) => void;
  next: Kana | undefined;
  dueCount: number;
  onLearn: () => void;
  onReview: () => void;
  fullReviewSuggested: boolean;
  onReviewAll: () => void;
  onPractice: () => void;
  onFlashcards: (mode: FlashcardMode) => void;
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

// Dashboard: learn from the open script's page; review, practise and flashcards cover every learned character.
export function Home({ deck, script, onScript, next, dueCount, onLearn, onReview, fullReviewSuggested, onReviewAll, onPractice, onFlashcards, onPick, onStats, onTransfer, onTips, onSettings, onChangelog }: Props) {
  const hasLearned = Object.keys(deck).length > 0;
  return (
    <section class="screen">
      <h1 class="title">Kana Sketch</h1>
      <Tabs options={SCRIPTS} labels={SCRIPT_LABELS} value={script} onChange={onScript} label="Script" />
      <div class="actions">
        <button class="primary" onClick={onLearn} disabled={!next}>
          {next ? `Learn ${next.char} (${next.romaji})` : `All ${script} learned`}
        </button>
        <button onClick={onReview} disabled={dueCount === 0}>
          Review · {dueCount} due
        </button>
        <button onClick={onPractice} disabled={!hasLearned}>
          Practice
        </button>
        <button onClick={onReviewAll} disabled={!hasLearned}>
          Review all · {Object.keys(deck).length}
        </button>
      </div>
      {hasLearned && fullReviewSuggested && (
        <p class="hint">It's been a week or more since you wrote every character. Try Review all.</p>
      )}
      <div class="actions">
        <span class="hint">Flashcards:</span>
        <button onClick={() => onFlashcards("read")} disabled={!hasLearned}>
          Read it
        </button>
        <button onClick={() => onFlashcards("listen")} disabled={!hasLearned}>
          Hear it
        </button>
      </div>

      {GRID_SECTIONS.map(({ label, keep }) => (
        <div key={label} class="grid" aria-label={`${script} ${label}`}>
          {KANA_BY_SCRIPT[script].filter(keep).map((k) => {
            const box = deck[k.char]?.box;
            return (
              <button
                class={`tile ${box ? `box-${box}` : "unlearned"}`}
                onClick={() => onPick(k.char)}
                title={box ? `Review ${k.romaji} (box ${box} of 5)` : `Learn ${k.romaji}`}
              >
                <span class="tile-char">{k.char}</span>
                <span class="tile-romaji">{k.romaji}</span>
              </button>
            );
          })}
        </div>
      ))}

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
