import { DEFAULT_GRADER, GRADERS, graderById } from "./stroke/graders";

const KEY = "kana-sketch:settings:v1";

export const TRACE_SPEEDS = {
  relaxed: { label: "Relaxed", secondsPerStroke: 1 },
  normal: { label: "Normal", secondsPerStroke: 0.55 },
  quick: { label: "Quick", secondsPerStroke: 0.3 },
} as const;

export const HANDS = {
  right: { label: "Right-handed" },
  left: { label: "Left-handed" },
} as const;

export const ROMAJI_MODES = {
  always: { label: "Always" },
  afterAnswer: { label: "After answering" },
  hidden: { label: "Hidden" },
} as const;

export const PITCH_MODES = {
  shown: { label: "Show" },
  hidden: { label: "Hide" },
} as const;

export const AUDIO_MODES = {
  on: { label: "On" },
  off: { label: "Off" },
} as const;

export const SPEAK_MOMENTS = {
  askKana: { label: "Asking for a kana", about: "When a review or flash card asks you for a kana." },
  traceKana: { label: "Tracing a kana", about: "When you start tracing or writing a kana you're learning." },
  revealKana: { label: "Kana answers", about: "When a kana's answer is shown." },
  askPhrase: { label: "Asking a phrase", about: "When a phrase card comes up. This gives away the missing sound." },
  revealPhrase: { label: "Phrase answers", about: "When you answer a phrase card." },
} as const;

export type SpeakMoment = keyof typeof SPEAK_MOMENTS;

export type SpeakOn = Record<SpeakMoment, boolean>;

const MOMENTS = Object.keys(SPEAK_MOMENTS) as SpeakMoment[];

const speakOnly = (...on: SpeakMoment[]): SpeakOn => Object.fromEntries(MOMENTS.map((m) => [m, on.includes(m)])) as SpeakOn;

export const SPEAK_PRESETS = {
  always: { label: "All the time", speakOn: speakOnly(...MOMENTS) },
  onAnswer: { label: "On answer", speakOn: speakOnly("revealKana", "revealPhrase") },
  never: { label: "Only when tapped", speakOn: speakOnly() },
} as const;

export type SpeakPreset = keyof typeof SPEAK_PRESETS;

// The preset these moments match, or null when they've been picked one by one.
export const presetFor = (speakOn: SpeakOn) =>
  (Object.keys(SPEAK_PRESETS) as SpeakPreset[]).find((p) => MOMENTS.every((m) => SPEAK_PRESETS[p].speakOn[m] === speakOn[m])) ?? null;

export type TraceSpeed = keyof typeof TRACE_SPEEDS;

export type RomajiMode = keyof typeof ROMAJI_MODES;

export type PitchMode = keyof typeof PITCH_MODES;

export type AudioMode = keyof typeof AUDIO_MODES;

export type Hand = keyof typeof HANDS;

// `voice` is a speech voice's voiceURI, or "" to let the app pick. `speakOn` is when the app reads aloud by itself.
export type Settings = {
  traceSpeed: TraceSpeed;
  hand: Hand;
  grader: string;
  romaji: RomajiMode;
  pitch: PitchMode;
  audio: AudioMode;
  voice: string;
  speakOn: SpeakOn;
};

const DEFAULTS: Settings = {
  traceSpeed: "normal",
  hand: "right",
  grader: DEFAULT_GRADER.id,
  romaji: "afterAnswer",
  pitch: "shown",
  audio: "on",
  voice: "",
  speakOn: SPEAK_PRESETS.onAnswer.speakOn,
};

const oneOf = (choices: Record<string, unknown>) => ({
  check: (value: unknown) => typeof value === "string" && value in choices,
  expected: `one of ${Object.keys(choices).join(", ")}`,
});

// Which values each setting accepts; voices differ per device, so any voice id is kept.
const RULES: { [K in keyof Settings]: { check: (value: unknown) => boolean; expected: string } } = {
  traceSpeed: oneOf(TRACE_SPEEDS),
  hand: oneOf(HANDS),
  grader: oneOf(Object.fromEntries(GRADERS.map((g) => [g.id, g]))),
  romaji: oneOf(ROMAJI_MODES),
  pitch: oneOf(PITCH_MODES),
  audio: oneOf(AUDIO_MODES),
  voice: { check: (value) => typeof value === "string", expected: "a voice id, or empty" },
  speakOn: {
    check: (value) =>
      typeof value === "object" && value !== null && MOMENTS.every((m) => typeof (value as Record<string, unknown>)[m] === "boolean"),
    expected: `true or false for each of ${MOMENTS.join(", ")}`,
  },
};

const KEYS = Object.keys(RULES) as (keyof Settings)[];

// Saved preferences, falling back to the defaults for anything missing or unrecognised.
export function loadSettings(): Settings {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? "{}") as Partial<Record<keyof Settings, unknown>>;
    return Object.fromEntries(KEYS.map((key) => [key, RULES[key].check(saved[key]) ? saved[key] : DEFAULTS[key]])) as Settings;
  } catch {
    return DEFAULTS;
  }
}

// The stroke grader the learner chose, or the default.
export const activeGrader = () => graderById(loadSettings().grader);

// Reflect settings that styling depends on onto the page, e.g. which side the main button sits.
export function applySettings(settings: Settings) {
  document.documentElement.dataset.hand = settings.hand;
}

export function saveSettings(settings: Settings) {
  for (const key of KEYS)
    if (!RULES[key].check(settings[key])) throw new Error(`Unknown ${key} ${JSON.stringify(settings[key])}; use ${RULES[key].expected}`);
  localStorage.setItem(KEY, JSON.stringify(settings));
  applySettings(settings);
}
