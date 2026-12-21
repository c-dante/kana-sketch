import { useEffect } from "preact/hooks";
import { SCRIPT_LABELS, type Kana } from "../data/kana";
import { speak, useSpeaker } from "../speech";

type Props = { kana: Kana; playKey?: number };

// Romaji and script prompt that pronounces the kana, auto-playing whenever the kana or playKey changes.
export function SpeakButton({ kana, playKey = 0 }: Props) {
  const speaker = useSpeaker(`Hear ${kana.romaji}`);

  useEffect(() => {
    if (speaker.state === "ready") speak(kana.char);
  }, [kana.char, speaker.state, playKey]);

  return (
    <div class="prompt">
      <button
        class="romaji"
        onClick={() => speaker.press(kana.char)}
        disabled={speaker.disabled}
        title={speaker.title}
        aria-label={speaker.muted ? `${kana.romaji} (${speaker.title})` : speaker.title}
      >
        {kana.romaji} <span aria-hidden="true">{speaker.icon}</span>
      </button>
      <span class="script-badge">{SCRIPT_LABELS[kana.script]}</span>
      {speaker.state === "missing" && <p class="hint small">No Japanese voice found in this browser, so audio is off.</p>}
    </div>
  );
}
