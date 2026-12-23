import { FEEDBACK_PATH, type Diagnostics, type FeedbackRequest } from "./feedback";
import { loadSettings } from "./settings";
import { chosenVoice, japaneseVoices } from "./speech";
import { APP_COMMIT, APP_VERSION } from "./version";

// Where feedback goes: the deployed Worker, the dev server's stand-in, or nowhere when a build wasn't given a URL.
const feedbackBase: string | undefined = import.meta.env.VITE_FEEDBACK_URL || (import.meta.env.DEV ? "" : undefined);

export const feedbackEnabled = feedbackBase !== undefined;

const SESSION_KEY = "kana-sketch:feedback-session";

// A random id for this browser tab, so the server can cap how much one session sends. It says nothing about who you are.
export function feedbackSession(): string {
  const saved = sessionStorage.getItem(SESSION_KEY);
  if (saved) return saved;
  const session = Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, "0")).join("");
  sessionStorage.setItem(SESSION_KEY, session);
  return session;
}

// The build, browser and speech setup to attach to a report, so a bug can be matched to what the learner was running.
export function collectDiagnostics(): Diagnostics {
  const chosen = chosenVoice();
  return {
    version: APP_VERSION,
    commit: APP_COMMIT,
    userAgent: navigator.userAgent,
    language: navigator.language,
    audio: loadSettings().audio,
    voices: japaneseVoices().map((v) => ({ name: v.name, lang: v.lang, local: v.localService, chosen: v === chosen })),
  };
}

const FAILURES: Record<number, string> = {
  413: "That message is too long to send. Shorten it and try again.",
  429: "Too many messages in a short time. Wait a minute and try again.",
};

// Send one report, throwing an error worded for the learner when it isn't accepted.
export async function sendFeedback(request: FeedbackRequest): Promise<void> {
  if (feedbackBase === undefined) throw new Error("Feedback isn't set up in this build; set VITE_FEEDBACK_URL when building");
  const response = await fetch(feedbackBase + FEEDBACK_PATH, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(request),
  }).catch(() => {
    throw new Error("Couldn't reach the feedback server. Check your connection and try again.");
  });
  if (response.ok) return;
  const reason = await response
    .json()
    .then((body: { error?: string }) => body.error)
    .catch(() => undefined);
  throw new Error(FAILURES[response.status] ?? `The feedback server turned this down: ${reason ?? `status ${response.status}`}`);
}
