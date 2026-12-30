import type { ComponentChildren } from "preact";
import { useMemo, useState } from "preact/hooks";
import { SettingsButton } from "../components/SettingsButton";
import { SpeakButton } from "../components/SpeakButton";
import { StrokeAnimation } from "../components/StrokeDemo";
import { kanaFor, type Kana } from "../data/kana";
import { pickChoices } from "../quiz/choices";
import { speakAt } from "../speech";

type FlashcardMode = "read" | "romaji";

type ModeSpec = {
  question: string;
  prompt: (kana: Kana, card: number) => ComponentChildren;
  label: (kana: Kana) => string;
  // The other side of an option, shown on it after a wrong pick.
  match: (kana: Kana) => string;
  optionClass: string;
};

const MODES: Record<FlashcardMode, ModeSpec> = {
  read: {
    question: "Which sound is this?",
    prompt: (kana, card) => (
      <div class="pad-surface">
        <StrokeAnimation key={card} kana={kana} class="pad-guide flash-strokes" />
      </div>
    ),
    label: (kana) => kana.romaji,
    match: (kana) => kana.char,
    optionClass: "choice-romaji",
  },
  romaji: {
    question: "Which character is this?",
    prompt: (kana, card) => <SpeakButton kana={kana} autoplay="askKana" playKey={card} />,
    label: (kana) => kana.char,
    match: (kana) => kana.romaji,
    optionClass: "choice-char",
  },
};

type Props = {
  initialQueue: string[];
  learned: string[];
  onExit: () => void;
};

// Multiple-choice recognition drill mixing kana-to-romaji and romaji-to-kana cards; a missed card goes back to the end of the queue. Doesn't touch the schedule.
export function Flashcards({ initialQueue, learned, onExit }: Props) {
  const [queue, setQueue] = useState(initialQueue);
  const [card, setCard] = useState(0);
  const [picked, setPicked] = useState<string | null>(null);
  const current = queue[0];
  const choices = useMemo(() => (current ? pickChoices(current, learned) : []), [current, card]);
  const spec = MODES[useMemo<FlashcardMode>(() => (Math.random() < 0.5 ? "read" : "romaji"), [card])];

  if (!current) {
    return (
      <section class="screen">
        <div class="big-char">✓</div>
        <p class="hint">Flash cards complete.</p>
        <div class="actions">
          <button class="primary" onClick={onExit}>
            Home
          </button>
        </div>
      </section>
    );
  }

  const kana = kanaFor(current);
  const correct = picked === current;
  const showsMatch = (char: string) => Boolean(picked) && !correct && (char === picked || char === current);

  const choose = (char: string) => {
    if (picked) return;
    setPicked(char);
    speakAt("revealKana", current);
  };

  const nextCard = () => {
    const rest = queue.slice(1);
    setQueue(correct ? rest : [...rest, current]);
    setPicked(null);
    setCard(card + 1);
  };

  const optionState = (char: string) => {
    if (!picked) return "";
    if (char === current) return "good";
    return char === picked ? "bad" : "faded";
  };

  return (
    <section class="screen" data-script={kana.script}>
      <header class="screen-header">
        <button class="link" onClick={onExit}>
          ← Home
        </button>
        <span class="header-end">
          <span class="step-label">
            Flash cards · {queue.length} left
          </span>
          <SettingsButton />
        </span>
      </header>

      <h2 class="task-title">{spec.question}</h2>
      {spec.prompt(kana, card)}

      <div class="choices">
        {choices.map((char) => (
          <button class={`choice ${spec.optionClass} ${optionState(char)}`} onClick={() => choose(char)} disabled={Boolean(picked)}>
            {spec.label(kanaFor(char))}
            {showsMatch(char) && <span class="choice-match">{spec.match(kanaFor(char))}</span>}
          </button>
        ))}
      </div>

      {picked && (
        <>
          {correct && <p class="verdict good">Right!</p>}
          <button class="primary" onClick={nextCard}>
            Next
          </button>
        </>
      )}
    </section>
  );
}
