import { useState } from "preact/hooks";
import { GraderDemo } from "../components/GraderDemo";
import { StrokeAnimation } from "../components/StrokeDemo";
import { PhraseRuby } from "../components/PhraseText";
import { kanaFor } from "../data/kana";
import { PHRASES } from "../quiz/phrases";
import { speak, useJapaneseVoices } from "../speech";
import {
  AUDIO_MODES,
  HANDS,
  PITCH_MODES,
  ROMAJI_MODES,
  SPEAK_MOMENTS,
  SPEAK_PRESETS,
  TRACE_SPEEDS,
  loadSettings,
  presetFor,
  saveSettings,
  type SpeakMoment,
  type SpeakOn,
  type SpeakPreset,
  type AudioMode,
  type Hand,
  type PitchMode,
  type RomajiMode,
  type TraceSpeed,
} from "../settings";
import { DEFAULT_GRADER, GRADERS, graderById } from "../stroke/graders";

const PREVIEW = kanaFor("あ");

const PITCH_PREVIEW = PHRASES.find((p) => p.text === "ありがとうございます")!;

// Pick which installed Japanese voice speaks, and try it.
function VoicePicker({ voice, onChange }: { voice: string; onChange: (voice: string) => void }) {
  const voices = useJapaneseVoices();
  if (voices === null) return <p class="hint small">Looking for Japanese voices…</p>;
  if (voices.length === 0) return <p class="hint small">No Japanese voice found in this browser, so there's nothing to play.</p>;
  return (
    <>
      <div class="actions">
        <select class="voice-select" aria-label="Voice" value={voices.some((v) => v.voiceURI === voice) ? voice : ""} onChange={(e) => onChange(e.currentTarget.value)}>
          <option value="">Automatic ({voices[0]!.name})</option>
          {voices.map((v) => (
            <option value={v.voiceURI}>
              {v.name}
              {v.localService ? "" : " (online)"}
            </option>
          ))}
        </select>
        <button onClick={() => speak("こんにちは")}>
          <span aria-hidden="true">🔊</span> Test
        </button>
      </div>
      <p class="hint small">Hear beeps or the wrong language? Try another voice, or turn audio off.</p>
    </>
  );
}

// When the app reads aloud by itself: a preset, or each moment picked on its own under Detailed.
function SpeakOnPicker({ speakOn, onChange }: { speakOn: SpeakOn; onChange: (speakOn: SpeakOn) => void }) {
  const preset = presetFor(speakOn);
  return (
    <>
      <h3 class="section-subtitle">Spoken Feedback</h3>
      <div class="actions" role="radiogroup" aria-label="Spoken Feedback">
        {(Object.keys(SPEAK_PRESETS) as SpeakPreset[]).map((p) => (
          <button role="radio" aria-checked={preset === p} class={preset === p ? "primary" : ""} onClick={() => onChange(SPEAK_PRESETS[p].speakOn)}>
            {SPEAK_PRESETS[p].label}
          </button>
        ))}
      </div>
      <p class="hint small">
        {preset ? "The 🔊 buttons always work." : "Custom: picked under Detailed."}
      </p>
      <details class="speak-moments">
        <summary>Detailed</summary>
        {(Object.keys(SPEAK_MOMENTS) as SpeakMoment[]).map((moment) => (
          <label class="check-row">
            <input type="checkbox" checked={speakOn[moment]} onChange={(e) => onChange({ ...speakOn, [moment]: e.currentTarget.checked })} />
            <span>
              {SPEAK_MOMENTS[moment].label}
              <span class="hint small">{SPEAK_MOMENTS[moment].about}</span>
            </span>
          </label>
        ))}
      </details>
    </>
  );
}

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
          ← Back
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

      <h2 class="section-title">Audio</h2>
      <p class="hint">Reads kana and phrases aloud with your browser's Japanese voice.</p>
      <div class="actions" role="radiogroup" aria-label="Audio">
        {(Object.keys(AUDIO_MODES) as AudioMode[]).map((audio) => (
          <button
            role="radio"
            aria-checked={settings.audio === audio}
            class={settings.audio === audio ? "primary" : ""}
            onClick={() => change({ ...settings, audio })}
          >
            {AUDIO_MODES[audio].label}
          </button>
        ))}
      </div>
      {settings.audio === "on" && (
        <>
          <VoicePicker voice={settings.voice} onChange={(voice) => change({ ...settings, voice })} />
          <SpeakOnPicker speakOn={settings.speakOn} onChange={(speakOn) => change({ ...settings, speakOn })} />
        </>
      )}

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
