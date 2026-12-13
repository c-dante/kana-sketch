import { SCRIPTS, type Script } from "../data/kana";

const LABELS: Record<Script, string> = { hiragana: "Hiragana あ", katakana: "Katakana ア" };

// One tab per script; adding a script to SCRIPTS adds its tab.
export function ScriptTabs({ script, onScript, label }: { script: Script; onScript: (script: Script) => void; label: string }) {
  return (
    <div class="tabs" role="tablist" aria-label={label}>
      {SCRIPTS.map((s) => (
        <button role="tab" class="tab" aria-selected={s === script} onClick={() => onScript(s)}>
          {LABELS[s]}
        </button>
      ))}
    </div>
  );
}
