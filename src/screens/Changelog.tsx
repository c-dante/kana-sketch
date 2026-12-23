import { ReleaseNotes } from "../components/ReleaseNotes";
import { SettingsButton } from "../components/SettingsButton";
import { APP_COMMIT, APP_VERSION, RELEASES } from "../version";

// Every release, newest first, with the exact build this is.
export function Changelog({ onExit }: { onExit: () => void }) {
  return (
    <section class="screen">
      <header class="screen-header">
        <button class="link" onClick={onExit}>
          ← Home
        </button>
        <span class="header-end">
          <span class="step-label">Changelog</span>
          <SettingsButton />
        </span>
      </header>
      <p class="hint small">
        You're on version {APP_VERSION} (build {APP_COMMIT}).
      </p>
      <div class="releases">
        {RELEASES.map((release) => (
          <ReleaseNotes key={release.version} release={release} detailed />
        ))}
      </div>
    </section>
  );
}
