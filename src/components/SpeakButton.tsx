import { useEffect } from "preact/hooks";
import { SCRIPT_LABELS, type Kana } from "../data/kana";
import type { SpeakMoment } from "../settings";
import { speakAt, useSpeaker } from "../speech";

type Props = { kana: Kana; autoplay: SpeakMoment; playKey?: number | string };

// Romaji and script prompt that pronounces the kana, playing by itself whenever the kana or playKey changes if the
// learner wants speech at that moment.
export function SpeakButton({ kana, autoplay, playKey = 0 }: Props) {
  const speaker = useSpeaker(`Hear ${kana.romaji}`);

  useEffect(() => {
    if (speaker.state === "ready") speakAt(autoplay, kana.char);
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
