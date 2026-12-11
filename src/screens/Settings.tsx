import { useState } from "preact/hooks";
import { StrokeAnimation } from "../components/StrokeDemo";
import { kanaFor } from "../data/kana";
import { TRACE_SPEEDS, loadSettings, saveSettings, type TraceSpeed } from "../settings";

const PREVIEW = kanaFor("あ");

// Preferences that change how the app plays, saved on this device.
export function Settings({ onExit }: { onExit: () => void }) {
  const [settings, setSettings] = useState(loadSettings);
  const [run, setRun] = useState(0);

  const chooseSpeed = (traceSpeed: TraceSpeed) => {
    const next = { ...settings, traceSpeed };
    saveSettings(next);
    setSettings(next);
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
    </section>
  );
}
