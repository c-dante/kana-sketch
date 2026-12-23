import { useState } from "preact/hooks";
import { DrawPad } from "../components/DrawPad";
import { SettingsButton } from "../components/SettingsButton";
import { SpeakButton } from "../components/SpeakButton";
import type { Kana } from "../data/kana";
import type { MistakeTally } from "../stats/stats";

type Step = "trace" | "recall" | "done";

type Props = {
  kana: Kana;
  next: Kana | undefined;
  dueCount: number;
  onLearned: (char: string, mistakes: MistakeTally) => void;
  onNext: () => void;
  onReview: () => void;
  onExit: () => void;
};

// Introduce one character: trace it over an animated stroke guide, then write it from memory.
export function Lesson({ kana, next, dueCount, onLearned, onNext, onReview, onExit }: Props) {
  const [step, setStep] = useState<Step>("trace");
  const [finishedWith, setFinishedWith] = useState<MistakeTally | null>(null);
  const [learned, setLearned] = useState(false);

  const continueFrom = (current: Step, mistakes: MistakeTally) => {
    setFinishedWith(null);
    if (current === "trace") return setStep("recall");
    if (!learned) onLearned(kana.char, mistakes);
    setLearned(true);
    setStep("done");
  };

  return (
    <section class="screen" data-script={kana.script}>
      <header class="screen-header">
        <button class="link" onClick={onExit}>
          ← Home
        </button>
        <span class="header-end">
          <span class="step-label">{STEP_LABELS[step]}</span>
          <SettingsButton />
        </span>
      </header>

      <SpeakButton kana={kana} autoplay="traceKana" />

      {step !== "done" && (
        <DrawPad key={step} kana={kana} guide={step === "trace"} onDone={setFinishedWith}>
          {finishedWith && (
            <button class="primary" onClick={() => continueFrom(step, finishedWith)}>
              Continue
            </button>
          )}
        </DrawPad>
      )}

      {step === "done" && (
        <>
          <div class="big-char">{kana.char}</div>
          <p class="hint">Learned! {kana.char} is now in your review deck.</p>
          <div class="actions decision">
            {next ? (
              <button class="primary" onClick={onNext}>
                Next: {next.char} ({next.romaji})
              </button>
            ) : (
              <p class="hint">That's every {kana.script}!</p>
            )}
            {dueCount > 0 && (
              <button class={next ? "" : "primary"} onClick={onReview}>
                Review · {dueCount} due
              </button>
            )}
            <button onClick={() => setStep("trace")}>Trace it again</button>
            <button onClick={onExit}>Home</button>
          </div>
        </>
      )}
    </section>
  );
}

const STEP_LABELS: Record<Step, string> = {
  trace: "Watch, then trace",
  recall: "Now from memory",
  done: "Done",
};
