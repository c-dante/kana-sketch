const KEY = "kana-sketch:settings:v1";

export const TRACE_SPEEDS = {
  relaxed: { label: "Relaxed", secondsPerStroke: 1 },
  normal: { label: "Normal", secondsPerStroke: 0.55 },
  quick: { label: "Quick", secondsPerStroke: 0.3 },
} as const;

export type TraceSpeed = keyof typeof TRACE_SPEEDS;

export type Settings = { traceSpeed: TraceSpeed };

const DEFAULTS: Settings = { traceSpeed: "normal" };

const isTraceSpeed = (value: unknown): value is TraceSpeed => typeof value === "string" && value in TRACE_SPEEDS;

// Saved preferences, falling back to the defaults for anything missing or unrecognised.
export function loadSettings(): Settings {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? "{}") as Partial<Record<keyof Settings, unknown>>;
    return { traceSpeed: isTraceSpeed(saved.traceSpeed) ? saved.traceSpeed : DEFAULTS.traceSpeed };
  } catch {
    return DEFAULTS;
  }
}

export function saveSettings(settings: Settings) {
  if (!isTraceSpeed(settings.traceSpeed))
    throw new Error(`Unknown trace speed "${settings.traceSpeed}"; use one of ${Object.keys(TRACE_SPEEDS).join(", ")}`);
  localStorage.setItem(KEY, JSON.stringify(settings));
}
