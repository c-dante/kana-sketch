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

export type TraceSpeed = keyof typeof TRACE_SPEEDS;

export type Hand = keyof typeof HANDS;

export type Settings = { traceSpeed: TraceSpeed; hand: Hand };

const DEFAULTS: Settings = { traceSpeed: "normal", hand: "right" };

const CHOICES: { [K in keyof Settings]: Record<Settings[K], unknown> } = { traceSpeed: TRACE_SPEEDS, hand: HANDS };

const valid = <K extends keyof Settings>(key: K, value: unknown): value is Settings[K] =>
  typeof value === "string" && value in CHOICES[key];

// Saved preferences, falling back to the defaults for anything missing or unrecognised.
export function loadSettings(): Settings {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? "{}") as Partial<Record<keyof Settings, unknown>>;
    return {
      traceSpeed: valid("traceSpeed", saved.traceSpeed) ? saved.traceSpeed : DEFAULTS.traceSpeed,
      hand: valid("hand", saved.hand) ? saved.hand : DEFAULTS.hand,
    };
  } catch {
    return DEFAULTS;
  }
}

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
