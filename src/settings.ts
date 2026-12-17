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

export type TraceSpeed = keyof typeof TRACE_SPEEDS;

export type RomajiMode = keyof typeof ROMAJI_MODES;

export type PitchMode = keyof typeof PITCH_MODES;

export type Hand = keyof typeof HANDS;

export type Settings = { traceSpeed: TraceSpeed; hand: Hand; grader: string; romaji: RomajiMode; pitch: PitchMode };

const DEFAULTS: Settings = { traceSpeed: "normal", hand: "right", grader: DEFAULT_GRADER.id, romaji: "afterAnswer", pitch: "shown" };

const CHOICES: { [K in keyof Settings]: Record<Settings[K], unknown> } = {
  traceSpeed: TRACE_SPEEDS,
  hand: HANDS,
  grader: Object.fromEntries(GRADERS.map((g) => [g.id, g])),
  romaji: ROMAJI_MODES,
  pitch: PITCH_MODES,
};

const valid = <K extends keyof Settings>(key: K, value: unknown): value is Settings[K] =>
  typeof value === "string" && value in CHOICES[key];

// Saved preferences, falling back to the defaults for anything missing or unrecognised.
export function loadSettings(): Settings {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? "{}") as Partial<Record<keyof Settings, unknown>>;
    return {
      traceSpeed: valid("traceSpeed", saved.traceSpeed) ? saved.traceSpeed : DEFAULTS.traceSpeed,
      hand: valid("hand", saved.hand) ? saved.hand : DEFAULTS.hand,
      grader: valid("grader", saved.grader) ? saved.grader : DEFAULTS.grader,
      romaji: valid("romaji", saved.romaji) ? saved.romaji : DEFAULTS.romaji,
      pitch: valid("pitch", saved.pitch) ? saved.pitch : DEFAULTS.pitch,
    };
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
  for (const key of Object.keys(CHOICES) as (keyof Settings)[])
    if (!valid(key, settings[key]))
      throw new Error(`Unknown ${key} "${settings[key]}"; use one of ${Object.keys(CHOICES[key]).join(", ")}`);
  localStorage.setItem(KEY, JSON.stringify(settings));
  applySettings(settings);
}
