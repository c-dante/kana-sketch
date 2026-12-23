import { useEffect, useState } from "preact/hooks";
import { GraderDemo } from "../components/GraderDemo";
import { StrokeAnimation } from "../components/StrokeDemo";
import { PhraseRuby } from "../components/PhraseText";
import { kanaFor } from "../data/kana";
import { PHRASES } from "../quiz/phrases";
import { ROMAJI_RULES } from "./Phrases";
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
  type Settings as SettingsValues,
  type TraceSpeed,
} from "../settings";
import { Segmented } from "../components/Segmented";
import { DEFAULT_GRADER, GRADERS, graderById } from "../stroke/graders";

const PREVIEW = kanaFor("あ");

const GRADER_OPTIONS: Record<string, { label: string }> = Object.fromEntries(
  GRADERS.map((g) => [g.id, { label: g === DEFAULT_GRADER ? `${g.name} (recommended)` : g.name }]),
);

const PHRASE_PREVIEW = PHRASES.find((p) => p.text === "ありがとうございます")!;

type RowProps<K extends string> = { label: string; options: Record<K, { label: string }>; value: K; onChange: (value: K) => void };

// One setting on a single line: its name, then its choices as a compact segmented control.
function SettingRow<K extends string>({ label, options, value, onChange }: RowProps<K>) {
  return (
    <div class="setting-row">
      <span class="setting-label">{label}</span>
      <Segmented label={label} options={options} value={value} onChange={onChange} />
    </div>
  );
}

type AudioProps = { settings: SettingsValues; onChange: (settings: SettingsValues) => void; onRecheck: () => void };

// Audio on or off, the voice and when it speaks. With no Japanese voice, audio is switched off and On waits for a re-check.
function AudioSettings({ settings, onChange, onRecheck }: AudioProps) {
  const voices = useJapaneseVoices();
  const missing = voices !== null && voices.length === 0;

  useEffect(() => {
    if (missing && settings.audio === "on") onChange({ ...settings, audio: "off" });
  }, [missing]);

  return (
    <>
      <h2 class="section-title">Audio</h2>
      <p class="hint">Reads kana and phrases aloud with your browser's Japanese voice.</p>
      <Segmented
        label="Audio"
        options={AUDIO_MODES}
        value={settings.audio}
        disabled={(audio) => audio === "on" && missing}
        onChange={(audio) => onChange({ ...settings, audio })}
      />
      {voices === null && <p class="hint small">Looking for Japanese voices…</p>}
      {missing && (
        <div class="notice warning" role="alert">
          <p>
            <strong>No Japanese voice found</strong>, so audio is off. Add a Japanese voice in your device's text-to-speech
            settings, or try another browser, then check again.
          </p>
          <button onClick={onRecheck}>Re-check voices</button>
        </div>
      )}
      {voices && voices.length > 0 && settings.audio === "on" && (
        <>
          <VoicePicker voices={voices} voice={settings.voice} onChange={(voice) => onChange({ ...settings, voice })} />
          <SpeakOnPicker speakOn={settings.speakOn} onChange={(speakOn) => onChange({ ...settings, speakOn })} />
        </>
      )}
    </>
  );
}

// Pick which installed Japanese voice speaks, and try it.
function VoicePicker({ voices, voice, onChange }: { voices: SpeechSynthesisVoice[]; voice: string; onChange: (voice: string) => void }) {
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
      <Segmented label="Spoken Feedback" options={SPEAK_PRESETS} value={preset} onChange={(p) => onChange(SPEAK_PRESETS[p].speakOn)} />
      {!preset && <p class="hint small">Custom: picked under Detailed.</p>}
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
  const [voiceChecks, setVoiceChecks] = useState(0);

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
      <Segmented label="Stroke playback speed" options={TRACE_SPEEDS} value={settings.traceSpeed} onChange={chooseSpeed} />
      <div class="settings-preview" onClick={() => setRun(run + 1)} title="Tap to replay">
        <StrokeAnimation key={`${settings.traceSpeed}-${run}`} kana={PREVIEW} class="settings-demo" />
      </div>
      <p class="hint small">Tap the preview to play it again.</p>

      <h2 class="section-title">Handedness</h2>
      <p class="hint">Puts the main button, like Next, and Back on the side your thumb reaches most easily.</p>
      <Segmented label="Handedness" options={HANDS} value={settings.hand} onChange={(hand) => change({ ...settings, hand })} />

      <section class="settings-group" aria-labelledby="phrases-settings">
        <h2 class="section-title" id="phrases-settings">
          Phrases
        </h2>
        <div class="phrase-preview">
          {([false, true] as const).map((answered) => (
            <figure>
              <PhraseRuby phrase={PHRASE_PREVIEW} romaji={ROMAJI_RULES[settings.romaji].shown(answered, false)} pitch={settings.pitch === "shown"} />
              <figcaption class="hint small">{answered ? "After answering" : "While answering"}</figcaption>
            </figure>
          ))}
        </div>
        <SettingRow label="Romaji" options={ROMAJI_MODES} value={settings.romaji} onChange={(romaji) => change({ ...settings, romaji })} />
        <SettingRow label="Pitch accent" options={PITCH_MODES} value={settings.pitch} onChange={(pitch) => change({ ...settings, pitch })} />
        <p class="hint small">The line over the kana marks where your voice goes high. The missing kana's sound stays hidden until you tap it or answer.</p>
      </section>

      <AudioSettings key={voiceChecks} settings={settings} onChange={change} onRecheck={() => setVoiceChecks(voiceChecks + 1)} />

      <h2 class="section-title">Stroke checking</h2>
      <p class="hint">How each stroke you write is judged. Pick one and trace below to feel the difference.</p>
      <Segmented label="Stroke checking" options={GRADER_OPTIONS} value={settings.grader} onChange={(grader) => change({ ...settings, grader })} />
      <GraderDemo grader={graderById(settings.grader)} />
    </section>
  );
}
