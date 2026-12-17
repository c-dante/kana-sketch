import { useState } from "preact/hooks";
import { GraderDemo } from "../components/GraderDemo";
import { StrokeAnimation } from "../components/StrokeDemo";
import { PhraseRuby } from "../components/PhraseText";
import { kanaFor } from "../data/kana";
import { PHRASES } from "../quiz/phrases";
import {
  HANDS,
  PITCH_MODES,
  ROMAJI_MODES,
  TRACE_SPEEDS,
  loadSettings,
  saveSettings,
  type Hand,
  type PitchMode,
  type RomajiMode,
  type TraceSpeed,
} from "../settings";
import { DEFAULT_GRADER, GRADERS, graderById } from "../stroke/graders";

const PREVIEW = kanaFor("あ");

const PITCH_PREVIEW = PHRASES.find((p) => p.text === "ありがとうございます")!;

// Preferences that change how the app plays, saved on this device.
export function Settings({ onExit }: { onExit: () => void }) {
  const [settings, setSettings] = useState(loadSettings);
  const [run, setRun] = useState(0);

  const change = (next: typeof settings) => {
    saveSettings(next);
    setSettings(next);
  };

  const chooseSpeed = (traceSpeed: TraceSpeed) => {
    change({ ...settings, traceSpeed });
    setRun(run + 1);
  };

  return (
    <section class="screen">
      <header class="screen-header">
        <button class="link" onClick={onExit}>
          ← Home
        </button>
        <span class="step-label">Settings</span>
      </header>

      <h2 class="section-title">Stroke playback speed</h2>
      <p class="hint">How fast the stroke order plays when it's shown to you or replayed.</p>
      <div class="actions" role="radiogroup" aria-label="Stroke playback speed">
        {(Object.keys(TRACE_SPEEDS) as TraceSpeed[]).map((speed) => (
          <button
            role="radio"
            aria-checked={settings.traceSpeed === speed}
            class={settings.traceSpeed === speed ? "primary" : ""}
            onClick={() => chooseSpeed(speed)}
          >
            {TRACE_SPEEDS[speed].label}
          </button>
        ))}
      </div>
      <div class="settings-preview" onClick={() => setRun(run + 1)} title="Tap to replay">
        <StrokeAnimation key={`${settings.traceSpeed}-${run}`} kana={PREVIEW} class="settings-demo" />
      </div>
      <p class="hint small">Tap the preview to play it again.</p>

      <h2 class="section-title">Handedness</h2>
      <p class="hint">Puts the main button, like Next, on the side your thumb reaches most easily.</p>
      <div class="actions" role="radiogroup" aria-label="Handedness">
        {(Object.keys(HANDS) as Hand[]).map((hand) => (
          <button
            role="radio"
            aria-checked={settings.hand === hand}
            class={settings.hand === hand ? "primary" : ""}
            onClick={() => change({ ...settings, hand })}
          >
            {HANDS[hand].label}
          </button>
        ))}
      </div>

      <h2 class="section-title">Romaji in phrases</h2>
      <p class="hint">When to show the romaji under phrases. The missing kana's sound stays hidden until you tap it or answer.</p>
      <div class="actions" role="radiogroup" aria-label="Romaji in phrases">
        {(Object.keys(ROMAJI_MODES) as RomajiMode[]).map((romaji) => (
          <button
            role="radio"
            aria-checked={settings.romaji === romaji}
            class={settings.romaji === romaji ? "primary" : ""}
            onClick={() => change({ ...settings, romaji })}
          >
            {ROMAJI_MODES[romaji].label}
          </button>
        ))}
      </div>

      <h2 class="section-title">Pitch accent in phrases</h2>
      <p class="hint">A line over the kana marks where your voice goes high. No line means low.</p>
      <div class="actions" role="radiogroup" aria-label="Pitch accent in phrases">
        {(Object.keys(PITCH_MODES) as PitchMode[]).map((pitch) => (
          <button
            role="radio"
            aria-checked={settings.pitch === pitch}
            class={settings.pitch === pitch ? "primary" : ""}
            onClick={() => change({ ...settings, pitch })}
          >
            {PITCH_MODES[pitch].label}
          </button>
        ))}
      </div>
      <p class="pitch-preview">
        <PhraseRuby phrase={PITCH_PREVIEW} pitch={settings.pitch === "shown"} />
      </p>

      <h2 class="section-title">Stroke checking</h2>
      <p class="hint">How each stroke you write is judged. Pick one and trace below to feel the difference.</p>
      <div class="actions" role="radiogroup" aria-label="Stroke checking">
        {GRADERS.map((grader) => (
          <button
            role="radio"
            aria-checked={settings.grader === grader.id}
            class={settings.grader === grader.id ? "primary" : ""}
            onClick={() => change({ ...settings, grader: grader.id })}
          >
            {grader.name}
            {grader === DEFAULT_GRADER && " (recommended)"}
          </button>
        ))}
      </div>
      <GraderDemo grader={graderById(settings.grader)} />
    </section>
  );
}
