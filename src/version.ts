import changelogText from "../CHANGELOG.md?raw";
import { parseChangelog } from "./changelog";

// Filled in at build time by vite.config.ts.
export const APP_VERSION: string = __APP_VERSION__;
export const APP_COMMIT: string = __APP_COMMIT__;

export const RELEASES = parseChangelog(changelogText);

const LAST_SEEN_KEY = "kana-sketch:last-seen-version";

export function lastSeenVersion(): string | null {
  try {
    return localStorage.getItem(LAST_SEEN_KEY);
  } catch {
    return null;
  }
}

export function markVersionSeen(): void {
  try {
    localStorage.setItem(LAST_SEEN_KEY, APP_VERSION);
  } catch {
    // Storage is unavailable (private mode, quota): the popup just shows again next time.
  }
}
