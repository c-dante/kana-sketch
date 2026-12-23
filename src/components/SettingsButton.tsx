import { useContext } from "preact/hooks";
import { OpenOverlay } from "../navigation";

// The 🔧 that opens Settings over the current screen, which picks up where it was on Back.
export function SettingsButton() {
  const open = useContext(OpenOverlay);
  return (
    <button class="icon-link" onClick={() => open({ name: "settings" })} aria-label="Settings" title="Settings">
      <span aria-hidden="true">🔧</span>
    </button>
  );
}
