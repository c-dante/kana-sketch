import { useState } from "preact/hooks";
import { DrawPad } from "../components/DrawPad";
import { SettingsButton } from "../components/SettingsButton";
import { SpeakButton } from "../components/SpeakButton";
import { kanaFor, type Kana } from "../data/kana";
import { speakAt } from "../speech";
import { failingMistakes, type MistakeTally } from "../stats/stats";

export const PASS_MAX_MISTAKES = 1;

type Result = { remembered: boolean; mistakes: number; relearning: boolean; extra: boolean };

type Phase =
  | { name: "write" }
  | { name: "trace"; traced: boolean }
  | { name: "recall" }
  | { name: "result"; result: Result };

const WRITE: Phase = { name: "write" };

type Props = {
  title: string;
  initialQueue: string[];
  next: Kana | undefined;
  // retry is true when a card missed earlier in this session comes round again; only the first try moves it.
  onGrade: (char: string, remembered: boolean, mistakes: MistakeTally | null, retry: boolean) => void;
  // Skip the "complete" summary and leave as soon as the last card is done, as when practising one character.
  exitWhenDone?: boolean;
  onLearn: () => void;
  onExit: () => void;
};

// Flash-card review: hear the sound and see the romaji, write the kana, then see how it went.
// A missed card is traced and then written from memory until it comes out right, then goes back in the queue.
export function Review({ title, initialQueue, next, onGrade, exitWhenDone = false, onLearn, onExit }: Props) {
  const [queue, setQueue] = useState(initialQueue);
  const [missed, setMissed] = useState<ReadonlySet<string>>(new Set());
  const [pad, setPad] = useState(0);
  const [phase, setPhase] = useState<Phase>(WRITE);
  const [extra, setExtra] = useState(false);
  const current = queue[0];

  if (!current) {
    return (
      <section class="screen">
        <div class="big-char">✓</div>
        <p class="hint">{title} complete.</p>
        <div class="actions decision">
          {next && (
            <button class="primary" onClick={onLearn}>
              Learn {next.char} ({next.romaji})
            </button>
          )}
          <button class={next ? "" : "primary"} onClick={onExit}>
            Home
          </button>
        </div>
      </section>
    );
  }

  const kana = kanaFor(current);

  const show = (phase: Phase) => {
    setPhase(phase);
    setPad(pad + 1);
  };

  const judge = (tally: MistakeTally) => {
    const mistakes = failingMistakes(tally);
    const remembered = mistakes <= PASS_MAX_MISTAKES;
    const relearning = phase.name === "recall";
    if (!relearning) {
      onGrade(current, remembered, tally, missed.has(current));
      if (!remembered) setMissed(new Set(missed).add(current));
    }
    setPhase({ name: "result", result: { remembered, mistakes, relearning, extra } });
    speakAt("revealKana", current);
  };

  const giveUp = () => {
    if (phase.name === "write") {
      onGrade(current, false, null, missed.has(current));
      setMissed(new Set(missed).add(current));
    }
    show({ name: "trace", traced: false });
  };

  const nextCard = (passedFirstTime: boolean) => {
    const rest = queue.slice(1);
    const done = passedFirstTime && rest.length === 0;
    if (done && exitWhenDone) return onExit();
    setQueue(passedFirstTime ? rest : [...rest, current]);
    setExtra(false);
    show(WRITE);
  };

  // Trace and recall a card again by choice after passing it; it isn't counted as a miss or sent round again.
  const traceAgain = () => {
    setExtra(true);
    show({ name: "trace", traced: false });
  };

  return (
    <section class="screen" data-script={kana.script}>
      <header class="screen-header">
        <button class="link" onClick={onExit}>
          ← Home
        </button>
        <span class="header-end">
          <span class="step-label">
            {title} · {queue.length} left
          </span>
          <SettingsButton />
        </span>
      </header>

      <SpeakButton kana={kana} autoplay={phase.name === "write" ? "askKana" : "traceKana"} playKey={pad} />

      {phase.name === "trace" ? (
        <DrawPad
          key={pad}
          kana={kana}
          guide
          onDone={(_, notes) => (notes.length ? setPhase({ name: "trace", traced: true }) : show({ name: "recall" }))}
        >
          {phase.traced ? (
            <button class="primary" onClick={() => show({ name: "recall" })}>
              Now write it from memory
            </button>
          ) : (
            <p class="hint">Trace it over the guide while you say it.</p>
          )}
        </DrawPad>
      ) : (
        <DrawPad key={pad} kana={kana} guide={false} revealed={phase.name === "result"} onDone={judge}>
          {phase.name === "recall" && <p class="hint">Now write it from memory.</p>}
          {phase.name === "result" && (
            <>
              <p class={`verdict ${phase.result.remembered ? "good" : "bad"}`}>{describe(phase.result)}</p>
              {phase.result.remembered ? (
                <div class="actions decision">
                  <button class="primary" onClick={() => nextCard(phase.result.extra || !phase.result.relearning)}>
                    Next
                  </button>
                  <button onClick={traceAgain}>Trace it again</button>
                </div>
              ) : (
                <button class="primary" onClick={() => show({ name: "trace", traced: false })}>
                  Trace it
                </button>
              )}
            </>
          )}
        </DrawPad>
      )}
      {(phase.name === "write" || phase.name === "recall") && (
        <button class="link" onClick={giveUp}>
          I don't remember. Show me
        </button>
      )}
    </section>
  );
}

function describe({ remembered, mistakes, relearning, extra }: Result): string {
  if (!remembered) return `${mistakes} mistakes. Trace it, then write it once more.`;
  if (relearning && !extra) return "Got it. It'll come back once more before you finish.";
  return mistakes === 0 ? "Perfect!" : "Got it, with one slip.";
}
