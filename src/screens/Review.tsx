import { useState } from "preact/hooks";
import { DrawPad } from "../components/DrawPad";
import { SpeakButton } from "../components/SpeakButton";
import { kanaFor, type Kana } from "../data/kana";
import { totalMistakes, type MistakeTally } from "../stats/stats";

const PASS_MAX_MISTAKES = 1;

type Result = { remembered: boolean; mistakes: number; relearning: boolean };

type Phase = { name: "write" } | { name: "trace" } | { name: "recall" } | { name: "result"; result: Result };

const WRITE: Phase = { name: "write" };

type Props = {
  title: string;
  initialQueue: string[];
  next: Kana | undefined;
  // retry is true when a card missed earlier in this session comes round again; only the first try moves it.
  onGrade: (char: string, remembered: boolean, mistakes: MistakeTally | null, retry: boolean) => void;
  onComplete?: () => void;
  onLearn: () => void;
  onExit: () => void;
};

// Flash-card review: hear the sound and see the romaji, write the kana, then see how it went.
// A missed card is traced and then written from memory until it comes out right, then goes back in the queue.
export function Review({ title, initialQueue, next, onGrade, onComplete, onLearn, onExit }: Props) {
  const [queue, setQueue] = useState(initialQueue);
  const [missed, setMissed] = useState<ReadonlySet<string>>(new Set());
  const [pad, setPad] = useState(0);
  const [phase, setPhase] = useState<Phase>(WRITE);
  const current = queue[0];

  if (!current) {
    return (
      <section class="screen">
        <div class="big-char">✓</div>
        <p class="hint">{title} complete.</p>
        <div class="actions">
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
    const mistakes = totalMistakes(tally);
    const remembered = mistakes <= PASS_MAX_MISTAKES;
    const relearning = phase.name === "recall";
    if (!relearning) {
      onGrade(current, remembered, tally, missed.has(current));
      if (!remembered) setMissed(new Set(missed).add(current));
    }
    setPhase({ name: "result", result: { remembered, mistakes, relearning } });
  };

  const giveUp = () => {
    if (phase.name === "write") {
      onGrade(current, false, null, missed.has(current));
      setMissed(new Set(missed).add(current));
    }
    show({ name: "trace" });
  };

  const nextCard = (passedFirstTime: boolean) => {
    const rest = queue.slice(1);
    setQueue(passedFirstTime ? rest : [...rest, current]);
    if (passedFirstTime && rest.length === 0) onComplete?.();
    show(WRITE);
  };

  return (
    <section class="screen">
      <header class="screen-header">
        <button class="link" onClick={onExit}>
          ← Home
        </button>
        <span class="step-label">
          {title} · {queue.length} left
        </span>
      </header>

      <SpeakButton kana={kana} playKey={pad} />

      {phase.name === "trace" ? (
        <DrawPad key={pad} kana={kana} guide onDone={() => show({ name: "recall" })}>
          <p class="hint">Trace it over the guide while you say it.</p>
        </DrawPad>
      ) : (
        <DrawPad key={pad} kana={kana} guide={false} revealed={phase.name === "result"} onDone={judge}>
          {phase.name === "recall" && <p class="hint">Now write it from memory.</p>}
          {phase.name === "result" && (
            <>
              <p class={`verdict ${phase.result.remembered ? "good" : "bad"}`}>{describe(phase.result)}</p>
              {phase.result.remembered ? (
                <button class="primary" onClick={() => nextCard(!phase.result.relearning)}>
                  Next
                </button>
              ) : (
                <button class="primary" onClick={() => show({ name: "trace" })}>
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

function describe({ remembered, mistakes, relearning }: Result): string {
  if (!remembered) return `${mistakes} mistakes. Trace it, then write it once more.`;
  if (relearning) return "Got it. It'll come back once more before you finish.";
  return mistakes === 0 ? "Perfect!" : "Got it, with one slip.";
}
