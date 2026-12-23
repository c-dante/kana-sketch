import { useState } from "preact/hooks";
import { Segmented } from "../components/Segmented";
import {
  FEEDBACK_KIND_LABELS,
  FEEDBACK_LIMITS,
  type FeedbackDrawing,
  type FeedbackKind,
  type FeedbackRequest,
} from "../feedback";
import { collectDiagnostics, feedbackSession, sendFeedback } from "../feedback-client";

type Status = { name: "editing" } | { name: "sending" } | { name: "sent" } | { name: "failed"; error: string };

const PLACEHOLDERS: Record<FeedbackKind, string> = {
  bug: "What happened, and what did you expect? Which kana or phrase?",
  idea: "What would make Kana Sketch more useful to you?",
  other: "What's on your mind?",
};

const DRAWING_PLACEHOLDER = "What should it have accepted or rejected? Which stroke?";

type Props = { drawing?: FeedbackDrawing; onExit: () => void };

const pathOf = (points: { x: number; y: number }[]) => points.map((p, i) => `${i ? "L" : "M"}${p.x} ${p.y}`).join("");

// The attached drawing as it was graded: the model strokes faintly behind, accepted strokes in ink and rejected ones in red.
function DrawingPreview({ drawing }: { drawing: FeedbackDrawing }) {
  const rejected = drawing.attempts.filter((a) => a.verdict !== "ok").length;
  return (
    <figure class="feedback-drawing">
      <svg viewBox="0 0 109 109" role="img" aria-label={`Your drawing of ${drawing.char}`}>
        {drawing.references.map((stroke) => (
          <path d={pathOf(stroke)} class="reference" />
        ))}
        {drawing.attempts.map((attempt) => (
          <path d={pathOf(attempt.points)} class={attempt.verdict === "ok" ? "accepted" : "rejected"} />
        ))}
      </svg>
      <figcaption class="hint small">
        {drawing.attempts.length - rejected} accepted · {rejected} rejected
      </figcaption>
    </figure>
  );
}

// Send a bug report or idea to the maintainer, optionally with the drawing being graded, showing exactly what will be sent first.
export function Feedback({ drawing, onExit }: Props) {
  const [kind, setKind] = useState<FeedbackKind>("bug");
  const [message, setMessage] = useState("");
  const [includeDiagnostics, setIncludeDiagnostics] = useState(true);
  const [includeDrawing, setIncludeDrawing] = useState(true);
  const [status, setStatus] = useState<Status>({ name: "editing" });

  const request: FeedbackRequest = {
    session: feedbackSession(),
    message: message.trim(),
    kind,
    ...(includeDiagnostics && { diagnostics: collectDiagnostics() }),
    ...(drawing && includeDrawing && { drawing }),
  };

  const submit = async () => {
    setStatus({ name: "sending" });
    try {
      await sendFeedback(request);
      setStatus({ name: "sent" });
    } catch (error) {
      setStatus({ name: "failed", error: error instanceof Error ? error.message : String(error) });
    }
  };

  const header = (
    <header class="screen-header">
      <button class="link" onClick={onExit}>
        ← Back
      </button>
      <span class="step-label">Feedback</span>
    </header>
  );

  if (status.name === "sent") {
    return (
      <section class="screen">
        {header}
        <h2 class="section-title">Thanks!</h2>
        <p class="hint">Your feedback was sent.</p>
        <div class="actions">
          <button class="primary" onClick={onExit}>
            Back
          </button>
          <button
            onClick={() => {
              setMessage("");
              setStatus({ name: "editing" });
            }}
          >
            Send more
          </button>
        </div>
      </section>
    );
  }

  return (
    <section class="screen">
      {header}
      <h2 class="section-title">Send feedback</h2>
      <Segmented label="Kind of feedback" options={FEEDBACK_KIND_LABELS} value={kind} onChange={setKind} />
      <textarea
        class="feedback-field"
        rows={6}
        maxLength={FEEDBACK_LIMITS.message}
        placeholder={drawing && includeDrawing ? DRAWING_PLACEHOLDER : PLACEHOLDERS[kind]}
        value={message}
        onInput={(e) => setMessage(e.currentTarget.value)}
        aria-label="Message"
      />
      {drawing && includeDrawing && <DrawingPreview drawing={drawing} />}
      {drawing && (
        <label class="feedback-check">
          <input type="checkbox" checked={includeDrawing} onChange={(e) => setIncludeDrawing(e.currentTarget.checked)} />
          Include your drawing of {drawing.char} ({drawing.attempts.length} {drawing.attempts.length === 1 ? "stroke" : "strokes"} drawn)
        </label>
      )}
      <label class="feedback-check">
        <input type="checkbox" checked={includeDiagnostics} onChange={(e) => setIncludeDiagnostics(e.currentTarget.checked)} />
        Include app version, browser and voice info
      </label>
      <details class="feedback-preview">
        <summary>What gets sent</summary>
        <pre>{JSON.stringify(request, null, 2)}</pre>
      </details>
      {status.name === "failed" && <p class="hint warning">{status.error}</p>}
      <div class="actions">
        <button class="primary" onClick={submit} disabled={!request.message || status.name === "sending"}>
          {status.name === "sending" ? "Sending…" : "Send"}
        </button>
      </div>
      <p class="hint small">No account or tracking. Only what's shown above is sent.</p>
    </section>
  );
}
