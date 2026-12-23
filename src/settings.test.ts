import { beforeEach, describe, expect, it, vi } from "vitest";
import { loadSettings, presetFor, saveSettings, SPEAK_PRESETS } from "./settings";

describe("when the app speaks by itself", () => {
  beforeEach(() => {
    const store = new Map<string, string>();
    vi.stubGlobal("localStorage", { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => store.set(k, v) });
    vi.stubGlobal("document", { documentElement: { dataset: {} } });
  });

  it("speaks only on answers by default, so existing learners stop hearing every new kana", () => {
    expect(presetFor(loadSettings().speakOn)).toBe("onAnswer");
  });

  it("keeps moments picked one by one, which match no preset", () => {
    const speakOn = { ...SPEAK_PRESETS.never.speakOn, traceKana: true };
    saveSettings({ ...loadSettings(), speakOn });
    expect(loadSettings().speakOn).toEqual(speakOn);
    expect(presetFor(speakOn)).toBeNull();
  });

  it("falls back to the default when a saved choice is missing a moment", () => {
    localStorage.setItem("kana-sketch:settings:v1", JSON.stringify({ speakOn: { askKana: true } }));
    expect(loadSettings().speakOn).toEqual(SPEAK_PRESETS.onAnswer.speakOn);
  });
});
