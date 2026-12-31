import { useEffect, useMemo, useState } from "preact/hooks";
import { Gloss, PhraseRuby, useTaps } from "../components/PhraseText";
import { SettingsButton } from "../components/SettingsButton";
import { kanaFor } from "../data/kana";
import { pickChoices } from "../quiz/choices";
import { blankIndex, needsHint, spokenAs, type Phrase } from "../quiz/phrases";
import { loadSettings, type RomajiMode } from "../settings";
import { speakAt, useSpeaker } from "../speech";
import type { Deck } from "../srs/leitner";

type Props = {
  initialQueue: Phrase[];
  deck: Deck;
  onLearned: (char: string) => void;
  onExit: () => void;
};

// The Material Design "translate" icon (Apache 2.0).
const TranslateIcon = () => (
  <svg class="icon" viewBox="0 0 24 24" aria-hidden="true">
    <path
      fill="currentColor"
      d="M12.87 15.07l-2.54-2.51.03-.03c1.74-1.94 2.98-4.17 3.71-6.53H17V4h-7V2H8v2H1v1.99h11.17C11.5 7.92 10.44 9.75 9 11.35 8.07 10.32 7.3 9.19 6.69 8h-2c.73 1.63 1.73 3.17 2.98 4.56l-5.09 5.02L4 19l5-5 3.11 3.11.76-2.04zM18.5 10h-2L12 22h2l1.12-3h4.75L21 22h2l-4.5-12zm-2.62 7l1.62-4.33L19.12 17h-3.24z"
    />
  </svg>
);

// Per romaji setting: whether the romaji line shows, given an answer or a tap on Hint, and whether Hint is offered.
export const ROMAJI_RULES: Record<RomajiMode, { shown: (answered: boolean, asked: boolean) => boolean; canAsk: boolean }> = {
  always: { shown: () => true, canAsk: false },
  afterAnswer: { shown: (answered, asked) => answered || asked, canAsk: true },
  hidden: { shown: () => false, canAsk: false },
};

const NOTHING_SHOWN = { romaji: false, syllable: false, meaning: false };

// Fill one hidden kana in a phrase, with romaji and meaning a tap away; a miss goes to the end of the queue.
// A new kana answered right joins the deck; otherwise the schedule is untouched.
export function Phrases({ initialQueue, deck, onLearned, onExit }: Props) {
  const [queue, setQueue] = useState(initialQueue);
  const [card, setCard] = useState(0);
  const [picked, setPicked] = useState<string | null>(null);
  const [missed, setMissed] = useState<Set<Phrase>>(new Set());
  const [shown, setShown] = useState(NOTHING_SHOWN);
  const [unlocked, setUnlocked] = useState<string | null>(null);
  const settings = loadSettings();
  const romajiRule = ROMAJI_RULES[settings.romaji];
  const speaker = useSpeaker("Hear the phrase");
  const tapsFor = useTaps(card);
  const current = queue[0];
  const chars = current ? [...current.text] : [];
  const blank = useMemo(() => (current ? blankIndex(current, deck) : 0), [card]);
  const answer = chars[blank]!;
  const spoken = useMemo(() => (current ? spokenAs(current, blank) : null), [card]);
  const choices = useMemo(() => (current && spoken ? pickChoices(answer, Object.keys(deck), Math.random, spoken.soundsAlike) : []), [card]);

  useEffect(() => {
    if (current && speaker.state === "ready") speakAt("askPhrase", current.spoken);
  }, [card, speaker.state]);

  if (!current) {
    return (
      <section class="screen">
        <div class="big-char">✓</div>
        <p class="hint">Phrases complete.</p>
        <div class="actions">
          <button class="primary" onClick={onExit}>
            Home
          </button>
        </div>
      </section>
    );
  }

  const correct = picked === answer;
  const soundShown = Boolean(picked) || shown.syllable || needsHint(deck[answer]?.box ?? 1, missed.has(current));
  const meaningShown = Boolean(picked) || shown.meaning;
  const taps = tapsFor(current);
  const romajiShown = romajiRule.shown(Boolean(picked), shown.romaji);
  const show = (what: keyof typeof NOTHING_SHOWN) => setShown({ ...shown, [what]: true });
  const toggle = (what: keyof typeof NOTHING_SHOWN) => setShown({ ...shown, [what]: !shown[what] });

  const choose = (char: string) => {
    if (picked) return;
    setPicked(char);
    if (char === answer && !deck[answer]) {
      setUnlocked(answer);
      onLearned(answer);
    }
    speakAt("revealPhrase", current.spoken);
  };

  const nextCard = () => {
    const rest = queue.slice(1);
    setQueue(correct ? rest : [...rest, current]);
    if (!correct) setMissed(new Set(missed).add(current));
    setPicked(null);
    setShown(NOTHING_SHOWN);
    setUnlocked(null);
    setCard(card + 1);
  };

  const optionState = (char: string) => {
    if (!picked) return "";
    if (char === answer) return "good";
    return char === picked ? "bad" : "faded";
  };

  return (
    <section class="screen">
      <header class="screen-header">
        <button class="link" onClick={onExit}>
          ← Home
        </button>
        <span class="header-end">
          <span class="step-label">Phrases · {queue.length} left</span>
          <SettingsButton />
        </span>
      </header>

      <p class="phrase-text">
        <PhraseRuby
          phrase={current}
          romaji={romajiShown}
          pitch={settings.pitch === "shown"}
          taps={meaningShown ? taps : undefined}
          blank={{
            index: blank,
            revealed: Boolean(picked),
            state: picked ? (correct ? "good" : "bad") : "",
            soundMasked: !soundShown,
            onRevealSound: () => show("syllable"),
          }}
        />
      </p>

      <div class="phrase-tools">
        <button
          class="icon-button"
          onClick={() => speaker.press(current.spoken)}
          disabled={speaker.disabled}
          aria-label={speaker.title}
          title={speaker.title}
        >
          <span aria-hidden="true">{speaker.icon}</span>
        </button>
        {romajiRule.canAsk && (
          <button class="icon-button" aria-pressed={romajiShown} disabled={Boolean(picked)} onClick={() => toggle("romaji")} title="Show the romaji">
            <span aria-hidden="true">💡</span> Hint
          </button>
        )}
        <button
          class="icon-button"
          aria-pressed={meaningShown}
          disabled={Boolean(picked)}
          onClick={() => toggle("meaning")}
          aria-label="Show the translation"
          title="Show the translation"
        >
          <TranslateIcon />
        </button>
      </div>

      <div class="choices">
        {choices.map((char) => (
          <button class={`choice choice-char ${optionState(char)}`} onClick={() => choose(char)} disabled={Boolean(picked)}>
            {char}
          </button>
        ))}
      </div>

      {meaningShown && (
        <p class="phrase-meaning">
          <span class="phrase-meaning-label">Means</span>“<Gloss phrase={current} taps={taps} />”
        </p>
      )}

      {picked && (
        <>
          <p class={`verdict ${correct ? "good" : "bad"}`}>
            {correct ? "Right!" : `It's ${answer} (${kanaFor(answer).romaji}).`}
          </p>
          {spoken?.irregular && (
            <p class="hint">
              {answer} is usually {kanaFor(answer).romaji}, but here it's read {spoken.romaji}.
            </p>
          )}
          {unlocked === answer && <p class="hint">New kana: {answer} is now in your deck.</p>}
          <button class="primary" onClick={nextCard}>
            Next
          </button>
        </>
      )}
    </section>
  );
}
