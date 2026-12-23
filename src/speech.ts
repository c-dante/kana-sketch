import { useContext, useEffect, useState } from "preact/hooks";
import { OpenOverlay } from "./navigation";
import { loadSettings, type SpeakMoment } from "./settings";

const VOICE_WAIT_MS = 1500;

const supported = () => "speechSynthesis" in window;

// Japanese voices, best first: on-device voices before network ones, and eSpeak, which sounds robotic, last.
export function japaneseVoices(): SpeechSynthesisVoice[] {
  if (!supported()) return [];
  const rank = (v: SpeechSynthesisVoice) => (/espeak/i.test(v.name) ? 2 : 0) + (v.localService ? 0 : 1);
  return speechSynthesis
    .getVoices()
    .filter((v) => v.lang.replace("_", "-").toLowerCase().startsWith("ja"))
    .sort((a, b) => rank(a) - rank(b));
}

// The voice to speak with: the one picked in Settings if it's still installed, otherwise the best one; none when audio is off.
export function chosenVoice():SpeechSynthesisVoice | undefined {
  const { audio, voice } = loadSettings();
  if (audio === "off") return undefined;
  const voices = japaneseVoices();
  return voices.find((v) => v.voiceURI === voice) ?? voices[0];
}

// Pronounce Japanese text with the browser's speech engine, unless audio is off or there's no Japanese voice.
export function speak(text: string): void {
  const voice = chosenVoice();
  if (!voice) return;
  const utterance = new SpeechSynthesisUtterance(text);
  utterance.lang = voice.lang;
  utterance.voice = voice;
  utterance.rate = 0.8;
  if (speechSynthesis.speaking || speechSynthesis.pending) speechSynthesis.cancel();
  setTimeout(() => speechSynthesis.speak(utterance), 0);
}

// Read text aloud by itself at this moment, if the learner wants speech then.
export function speakAt(moment: SpeakMoment, text: string): void {
  if (loadSettings().speakOn[moment]) speak(text);
}

// The Japanese voices once the browser has listed them: null while it's still loading its list.
export function useJapaneseVoices(): SpeechSynthesisVoice[] | null {
  const [voices, setVoices] = useState<SpeechSynthesisVoice[] | null>(() => (japaneseVoices().length ? japaneseVoices() : null));

  useEffect(() => {
    if (!supported()) return setVoices([]);
    const check = () => {
      if (japaneseVoices().length) setVoices(japaneseVoices());
    };
    speechSynthesis.addEventListener("voiceschanged", check);
    const timer = setTimeout(() => setVoices(japaneseVoices()), VOICE_WAIT_MS);
    return () => {
      speechSynthesis.removeEventListener("voiceschanged", check);
      clearTimeout(timer);
    };
  }, []);

  return voices;
}

export type AudioState = "loading" | "ready" | "missing" | "off";

const MUTED_REASON = {
  missing: "No Japanese voice is installed for this browser",
  off: "Audio is off in Settings. Tap to open Settings",
} as const;

export type Speaker = { state: AudioState; muted: boolean; disabled: boolean; icon: string; title: string; press: (text: string) => void };

// One speak button: plays when audio is on, opens Settings when it's turned off there, and is disabled with no Japanese voice.
export function useSpeaker(label: string): Speaker {
  const voices = useJapaneseVoices();
  const open = useContext(OpenOverlay);
  const state: AudioState = loadSettings().audio === "off" ? "off" : voices === null ? "loading" : voices.length ? "ready" : "missing";
  const muted = state === "off" || state === "missing";
  return {
    state,
    muted,
    disabled: state === "missing",
    icon: muted ? "🔇" : "🔊",
    title: muted ? MUTED_REASON[state] : label,
    press: (text) => (state === "off" ? open({ name: "settings" }) : speak(text)),
  };
}
