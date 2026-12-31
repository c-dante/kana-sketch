import { useEffect, useRef, useState } from "preact/hooks";
import { Gloss, PhraseRuby, useTaps } from "../components/PhraseText";
import { SettingsButton } from "../components/SettingsButton";
import type { Phrase } from "../quiz/phrases";
import { checkAnswer, type Answer, type Card, type Slip } from "../quiz/translate";
import { loadSettings } from "../settings";
import { speakAt, useSpeaker } from "../speech";

type Props = {
  title: string;
  initialQueue: Card[];
  onExit: () => void;
};

// Where a card stands: still asking, checked against what was typed, or shown for the learner to grade themselves.
type Stage = { name: "asking"; unreadable: boolean } | { name: "checked"; answer: Exclude<Answer, { kind: "unreadable" }> } | { name: "shown" };

const ASKING: Stage = { name: "asking", unreadable: false };

// What was wrong with a typed answer, word by word when most of it was right.
function slipNote(phrase: Phrase, slips: Slip[]): string {
  if (slips.length === 0) return "Not quite.";
  const parts = slips.map(({ part }) => phrase.parts[part]!);
  const lead = parts.every((p) => p.kind === "particle") ? "Just the particle" : "Nearly";
  const notes = slips.map(({ typed }, i) => (typed ? `${parts[i]!.text}, not “${typed}”` : `${parts[i]!.text} is missing`));
  return `${lead}: ${notes.join("; ")}.`;
}

// Produce the Japanese for an English prompt: type it and have it checked, or show the answer and grade yourself.
// Tapping a word of the English shows its Japanese. A swap card shows a sentence to change one word of.
// A miss goes to the end of the queue; the schedule is untouched.
export function Translate({ title, initialQueue, onExit }: Props) {
  const [queue, setQueue] = useState(initialQueue);
  const [typed, setTyped] = useState("");
  const [stage, setStage] = useState<Stage>(ASKING);
  const [card, setCard] = useState(0);
  const tapsFor = useTaps(card);
  const input = useRef<HTMLInputElement>(null);
  const next = useRef<HTMLButtonElement>(null);
  const speaker = useSpeaker("Hear the phrase");
  const { romaji, pitch } = loadSettings();
  const current = queue[0];

  useEffect(() => {
    if (stage.name === "checked") next.current?.focus();
  }, [stage]);

  if (!current) {
    return (
      <section class="screen">
        <div class="big-char">✓</div>
        <p class="hint">{title} complete.</p>
        <div class="actions">
          <button class="primary" onClick={onExit}>
            Home
          </button>
        </div>
      </section>
    );
  }

  const { phrase, model } = current;
  const taps = tapsFor(phrase);
  const modelTaps = model && tapsFor(model);
  const answerDisplay = { romaji: romaji !== "hidden", pitch: pitch === "shown" };
  const hint = taps.parts
    .map((index) => phrase.parts[index]!)
    .map((part) => (answerDisplay.romaji ? `${part.text} (${part.romaji})` : part.text))
    .join(" ");
  const tapPrompt = phrase.gloss.some((segment) => segment.parts.length) && "Stuck? Tap a word above to see it in Japanese.";

  const reveal = (revealed: Stage) => {
    setStage(revealed);
    speakAt("revealPhrase", phrase.spoken);
  };

  const check = (event: Event) => {
    event.preventDefault();
    if (!typed.trim()) return;
    const answer = checkAnswer(phrase, typed);
    if (answer.kind === "unreadable") return setStage({ name: "asking", unreadable: true });
    reveal({ name: "checked", answer });
  };

  const nextCard = (correct: boolean) => {
    const rest = queue.slice(1);
    setQueue(correct ? rest : [...rest, current]);
    setTyped("");
    setStage(ASKING);
    setCard(card + 1);
    if (stage.name === "checked") setTimeout(() => input.current?.focus(), 0);
  };

  return (
    <section class="screen">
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

      {model && modelTaps && (
        <figure class="swap-model">
          <PhraseRuby phrase={model} {...answerDisplay} taps={modelTaps} />
          <figcaption class="hint">
            “<Gloss phrase={model} taps={modelTaps} />”
          </figcaption>
        </figure>
      )}
      <h2 class="task-title">{model ? "Change one word to say" : "Say it in Japanese"}</h2>
      <p class="translate-prompt">
        “<Gloss phrase={phrase} taps={taps} />”
      </p>

      {stage.name === "asking" ? (
        <form class="translate-form" onSubmit={check}>
          <input
            ref={input}
            class="translate-input"
            value={typed}
            onInput={(event) => setTyped(event.currentTarget.value)}
            aria-label="Your answer in romaji or kana"
            placeholder="Romaji or kana"
            autocapitalize="off"
            autocomplete="off"
            autocorrect="off"
            spellcheck={false}
          />
          {stage.unreadable && (
            <p class="hint warning" role="alert">
              Type it in romaji or kana, without kanji.
            </p>
          )}
          <p class="hint" role="status">
            {hint || tapPrompt}
          </p>
          <div class="actions">
            <button class="primary" type="submit" disabled={!typed.trim()}>
              Check
            </button>
            <button type="button" onClick={() => reveal({ name: "shown" })}>
              Show answer
            </button>
            {model && !hint && (
              <button type="button" onClick={() => taps.tap("part", 0)}>
                <span aria-hidden="true">💡</span> Hint
              </button>
            )}
          </div>
        </form>
      ) : (
        <>
          {stage.name === "checked" && (
            <p class={`verdict ${stage.answer.kind === "right" ? "good" : "bad"}`} role="status">
              {stage.answer.kind === "right" ? "Right!" : slipNote(phrase, stage.answer.slips)}
            </p>
          )}
          {typed.trim() && <p class="hint">You wrote: {typed}</p>}
          {stage.name === "checked" && stage.answer.kind === "right" && stage.answer.also && (
            <p class="hint">{stage.answer.also} works. This is another way to say it:</p>
          )}
          <p class="phrase-text">
            <PhraseRuby phrase={phrase} {...answerDisplay} taps={taps} />
          </p>
          <div class="phrase-tools">
            <button
              class="icon-button"
              onClick={() => speaker.press(phrase.spoken)}
              disabled={speaker.disabled}
              aria-label={speaker.title}
              title={speaker.title}
            >
              <span aria-hidden="true">{speaker.icon}</span>
            </button>
          </div>
          {stage.name === "checked" ? (
            <div class="actions">
              <button ref={next} class="primary" onClick={() => nextCard(stage.answer.kind === "right")}>
                Next
              </button>
              {stage.answer.kind === "wrong" && <button onClick={() => nextCard(true)}>That was right</button>}
            </div>
          ) : (
            <div class="actions">
              <button class="primary" onClick={() => nextCard(true)}>
                Got it
              </button>
              <button onClick={() => nextCard(false)}>Missed it</button>
            </div>
          )}
        </>
      )}
    </section>
  );
}
