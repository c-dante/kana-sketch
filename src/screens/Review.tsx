import { useState } from "preact/hooks";
import { DrawPad } from "../components/DrawPad";
import { SpeakButton } from "../components/SpeakButton";
import { kanaFor, type Kana } from "../data/kana";
import { totalMistakes, type MistakeTally } from "../stats/stats";

const PASS_MAX_MISTAKES = 1;

type Result = { remembered: boolean; mistakes: number };

type Phase = { name: "write" } | { name: "result"; result: Result } | { name: "trace"; traced: boolean };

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
// A missed card must be traced over the stroke guide before it goes back in the queue.
export function Review({ title, initialQueue, next, onGrade, onComplete, onLearn, onExit }: Props) {
  const [queue, setQueue] = useState(initialQueue);
  const [missed, setMissed] = useState<ReadonlySet<string>>(new Set());
  const [attempt, setAttempt] = useState(0);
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

  const grade = (tally: MistakeTally) => {
    const mistakes = totalMistakes(tally);
    const remembered = mistakes <= PASS_MAX_MISTAKES;
    onGrade(current, remembered, tally, missed.has(current));
    if (!remembered) setMissed(new Set(missed).add(current));
    setPhase({ name: "result", result: { remembered, mistakes } });
  };

  const giveUp = () => {
    onGrade(current, false, null, missed.has(current));
    setMissed(new Set(missed).add(current));
    setPhase({ name: "trace", traced: false });
  };

  const nextCard = (remembered: boolean) => {
    const rest = queue.slice(1);
    setQueue(remembered ? rest : [...rest, current]);
    if (remembered && rest.length === 0) onComplete?.();
    setPhase(WRITE);
    setAttempt(attempt + 1);
  };

  const nextButton = (remembered: boolean) => (
    <button class="primary" onClick={() => nextCard(remembered)}>
      Next
    </button>
  );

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

      <SpeakButton kana={kana} playKey={attempt} />

      {phase.name === "trace" ? (
        <DrawPad
          key={`${attempt}-trace`}
          kana={kana}
          guide
          onDone={() => setPhase({ name: "trace", traced: true })}
        >
          {phase.traced ? nextButton(false) : <p class="hint">Trace it over the guide to lock it in.</p>}
        </DrawPad>
      ) : (
        <DrawPad key={attempt} kana={kana} guide={false} revealed={phase.name === "result"} onDone={grade}>
          {phase.name === "result" && (
            <>
              <p class={`verdict ${phase.result.remembered ? "good" : "bad"}`}>{describe(phase.result)}</p>
              {phase.result.remembered ? (
                nextButton(true)
              ) : (
                <button class="primary" onClick={() => setPhase({ name: "trace", traced: false })}>
                  Trace it
                </button>
              )}
            </>
          )}
        </DrawPad>
      )}
      {phase.name === "write" && (
        <button class="link" onClick={giveUp}>
          I don't remember. Show me
        </button>
      )}
    </section>
  );
}

function describe({ remembered, mistakes }: Result): string {
  if (!remembered) return `${mistakes} mistakes. Trace it once, and it'll come back around soon.`;
  return mistakes === 0 ? "Perfect!" : "Got it, with one slip.";
}
