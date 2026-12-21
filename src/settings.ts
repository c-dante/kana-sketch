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

export type TraceSpeed = keyof typeof TRACE_SPEEDS;

export type RomajiMode = keyof typeof ROMAJI_MODES;

export type PitchMode = keyof typeof PITCH_MODES;

export type AudioMode = keyof typeof AUDIO_MODES;

export type Hand = keyof typeof HANDS;

// `voice` is a speech voice's voiceURI, or "" to let the app pick.
export type Settings = { traceSpeed: TraceSpeed; hand: Hand; grader: string; romaji: RomajiMode; pitch: PitchMode; audio: AudioMode; voice: string };

const DEFAULTS: Settings = {
  traceSpeed: "normal",
  hand: "right",
  grader: DEFAULT_GRADER.id,
  romaji: "afterAnswer",
  pitch: "shown",
  audio: "on",
  voice: "",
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
    if (!RULES[key].check(settings[key])) throw new Error(`Unknown ${key} "${settings[key]}"; use ${RULES[key].expected}`);
  localStorage.setItem(KEY, JSON.stringify(settings));
  applySettings(settings);
}
