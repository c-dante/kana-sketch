import type { ComponentChildren } from "preact";
import { useEffect, useMemo, useRef, useState } from "preact/hooks";
import type { Kana } from "../data/kana";
import { saveExample, type StrokeAttempt } from "../examples";
import { emptyTally, type MistakeTally } from "../stats/stats";
import type { Point } from "../stroke/geometry";
import type { Judgement, Note } from "../stroke/grader";
import { activeGrader, loadSettings, saveSettings } from "../settings";
import { GRADERS, graderById } from "../stroke/graders";
import { applyFix, markPath } from "../stroke/marks";
import { samplePath } from "../stroke/sample";
import { ReplayButton, StrokeAnimation } from "./StrokeDemo";

const UNITS = 109;
const INK_WIDTH = 4;
const FAILS_BEFORE_HINT = 2;
const MIN_POINTS = 3;
const FIX_PERIOD_MS = 2400;

const COLORS = {
  grid: "#e4dccd",
  hint: "#f0a35e",
  ink: "#2b2622",
  rejected: "rgba(205, 70, 70, 0.55)",
  markRejected: "rgba(205, 70, 70, 0.9)",
  markNote: "rgba(232, 140, 50, 0.9)",
  ghost: "rgba(232, 140, 50, 0.4)",
};

type Feedback = { note: Note; stroke: Point[] };

type View = {
  inked: Point[][];
  rejected: Point[] | null;
  judgement: Judgement | null;
  notes: Feedback[];
  finished: boolean;
  showHint: boolean;
};

type Props = {
  kana: Kana;
  guide: boolean;
  revealed?: boolean;
  onDone: (mistakes: MistakeTally, notes: Note[]) => void;
  children?: ComponentChildren;
};

function strokePolyline(ctx: CanvasRenderingContext2D, points: Point[], color: string) {
  ctx.strokeStyle = color;
  ctx.beginPath();
  points.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
  ctx.stroke();
}

// What the pad points out right now: a rejection at once, or every note once the character is done.
function shownFeedback(view: View): { items: Feedback[]; rejection: boolean } {
  if (view.judgement && !view.judgement.ok && view.rejected) {
    const stroke = view.rejected;
    return { items: view.judgement.notes.map((note) => ({ note, stroke })), rejection: true };
  }
  return { items: view.finished ? view.notes : [], rejection: false };
}

const reducedMotion = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

// How far through its fix the ghost stroke is: easing there and back, or held at the fix without motion.
const fixAmount = (now: number) => (reducedMotion() ? 1 : (1 - Math.cos((2 * Math.PI * now) / FIX_PERIOD_MS)) / 2);

function paint(canvas: HTMLCanvasElement, kana: Kana, view: View, drawing: Point[] | null, now: number) {
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  const scale = canvas.width / UNITS;
  ctx.setTransform(scale, 0, 0, scale, 0, 0);

  ctx.strokeStyle = COLORS.grid;
  ctx.lineWidth = 0.5;
  ctx.setLineDash([2, 2]);
  ctx.beginPath();
  ctx.moveTo(UNITS / 2, 0);
  ctx.lineTo(UNITS / 2, UNITS);
  ctx.moveTo(0, UNITS / 2);
  ctx.lineTo(UNITS, UNITS / 2);
  ctx.stroke();
  ctx.setLineDash([]);

  ctx.lineWidth = INK_WIDTH;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  const next = kana.strokes[view.inked.length];
  if (next && view.showHint) {
    ctx.strokeStyle = COLORS.hint;
    ctx.stroke(new Path2D(next));
  }
  view.inked.forEach((points) => strokePolyline(ctx, points, COLORS.ink));
  if (view.rejected) strokePolyline(ctx, view.rejected, COLORS.rejected);
  if (drawing) strokePolyline(ctx, drawing, COLORS.ink);

  if (drawing) return;
  const { items, rejection } = shownFeedback(view);
  ctx.lineWidth = INK_WIDTH * 0.7;
  for (const { note, stroke } of items)
    if (note.fix) strokePolyline(ctx, applyFix(stroke, note.fix, fixAmount(now)), COLORS.ghost);
  ctx.strokeStyle = rejection ? COLORS.markRejected : COLORS.markNote;
  ctx.lineWidth = 1.2;
  for (const { note } of items) if (note.mark) ctx.stroke(new Path2D(markPath(note.mark)));
}

// A rejection speaks up at once; notes on accepted strokes wait until the character is done.
function feedbackText(view: View, progress: string): string {
  if (view.judgement && !view.judgement.ok) return view.judgement.notes.map((n) => n.message).join(" ");
  if (!view.finished || view.notes.length === 0) return progress;
  return `${progress} ${view.notes.map((f) => f.note.message).join(" ")}`;
}

// Hollow outline of the reference strokes, drawn beneath the learner's ink for comparison.
function AnswerOutline({ kana }: { kana: Kana }) {
  return (
    <svg viewBox={`0 0 ${UNITS} ${UNITS}`} class="pad-answer" aria-hidden="true">
      {kana.strokes.map((d) => (
        <path d={d} class="answer-outer" />
      ))}
      {kana.strokes.map((d) => (
        <path d={d} class="answer-inner" />
      ))}
    </svg>
  );
}

// Canvas the learner draws on; each stroke is graded in order, with an optional animated guide underneath
// and, once revealed, the stroke animation played over the learner's ink.
export function DrawPad({ kana, guide, revealed = false, onDone, children }: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const drawingRef = useRef<Point[] | null>(null);
  const [inked, setInked] = useState<Point[][]>([]);
  const [mistakes, setMistakes] = useState<MistakeTally>(emptyTally);
  const [failsOnStroke, setFailsOnStroke] = useState(0);
  const [rejected, setRejected] = useState<Point[] | null>(null);
  const [judgement, setJudgement] = useState<Judgement | null>(null);
  const [notes, setNotes] = useState<Feedback[]>([]);
  const [grader, setGrader] = useState(activeGrader);
  const [demoRun, setDemoRun] = useState(0);
  const [saveStatus, setSaveStatus] = useState<string | null>(null);
  const attemptsRef = useRef<StrokeAttempt[]>([]);

  const references = useMemo(() => kana.strokes.map(samplePath), [kana]);
  const finished = inked.length === kana.strokes.length;
  const locked = finished || revealed;
  const view: View = { inked, rejected, judgement, notes, finished, showHint: !locked && (guide || failsOnStroke >= FAILS_BEFORE_HINT) };
  const viewRef = useRef(view);
  viewRef.current = view;

  const repaint = () => {
    if (canvasRef.current) paint(canvasRef.current, kana, viewRef.current, drawingRef.current, performance.now());
  };

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const fitToLayout = () => {
      const size = Math.round(canvas.getBoundingClientRect().width * devicePixelRatio);
      canvas.width = size;
      canvas.height = size;
      repaint();
    };
    fitToLayout();
    const observer = new ResizeObserver(fitToLayout);
    observer.observe(canvas);
    return () => observer.disconnect();
  }, []);

  useEffect(repaint, [inked, rejected, judgement, notes, view.showHint, kana]);

  const animating = shownFeedback(view).items.some((f) => f.note.fix);
  useEffect(() => {
    if (!animating) return;
    let frame = requestAnimationFrame(function tick() {
      repaint();
      frame = requestAnimationFrame(tick);
    });
    return () => cancelAnimationFrame(frame);
  }, [animating]);

  const toUnits = (event: PointerEvent): Point => {
    const rect = canvasRef.current!.getBoundingClientRect();
    return {
      x: ((event.clientX - rect.left) / rect.width) * UNITS,
      y: ((event.clientY - rect.top) / rect.height) * UNITS,
    };
  };

  const onPointerDown = (event: PointerEvent) => {
    if (locked) return;
    (event.currentTarget as HTMLCanvasElement).setPointerCapture(event.pointerId);
    drawingRef.current = [toUnits(event)];
    setRejected(null);
    repaint();
  };

  const onPointerMove = (event: PointerEvent) => {
    if (!drawingRef.current) return;
    drawingRef.current.push(toUnits(event));
    repaint();
  };

  const onPointerUp = () => {
    const drawn = drawingRef.current;
    drawingRef.current = null;
    if (!drawn || drawn.length < MIN_POINTS) return repaint();

    const result = grader.judge({ drawn, accepted: inked, references });
    attemptsRef.current.push({
      expectedStroke: inked.length,
      verdict: result.ok ? "ok" : result.reason,
      grader: grader.id,
      points: drawn,
    });
    setJudgement(result);
    if (result.ok) return accept(drawn, result.notes, mistakes);
    setMistakes({ ...mistakes, [result.reason]: mistakes[result.reason] + 1 });
    setFailsOnStroke(failsOnStroke + 1);
    setRejected(drawn);
  };

  const accept = (drawn: Point[], strokeNotes: Note[], tally: MistakeTally) => {
    const nowInked = [...inked, drawn];
    const nowNotes = [...notes, ...strokeNotes.map((note) => ({ note, stroke: drawn }))];
    setInked(nowInked);
    setNotes(nowNotes);
    setFailsOnStroke(0);
    if (nowInked.length === kana.strokes.length) onDone(tally, nowNotes.map((f) => f.note));
  };

  // The learner says the grader got it wrong: take the stroke as drawn and drop the mistake it cost.
  const overrule = () => {
    if (!rejected || !judgement || judgement.ok) return;
    const attempt = attemptsRef.current.at(-1);
    if (attempt) Object.assign(attempt, { overruled: true, label: "accept" });
    const tally = { ...mistakes, [judgement.reason]: mistakes[judgement.reason] - 1 };
    setMistakes(tally);
    setRejected(null);
    setJudgement(null);
    accept(rejected, [], tally);
  };

  const clear = () => {
    attemptsRef.current = [];
    setInked([]);
    setRejected(null);
    setFailsOnStroke(0);
    setJudgement(null);
    setNotes([]);
    setSaveStatus(null);
  };

  const save = async () => {
    if (attemptsRef.current.length === 0) return setSaveStatus("Draw something before saving.");
    const note = prompt("What's wrong with this grading? (optional)");
    if (note === null) return setSaveStatus("Save cancelled.");
    setSaveStatus("Saving…");
    try {
      const file = await saveExample({
        char: kana.char,
        mode: guide ? "trace" : "recall",
        note,
        attempts: attemptsRef.current,
        references,
      });
      setSaveStatus(`Saved ${file}`);
    } catch (error) {
      setSaveStatus(`Save failed: ${error instanceof Error ? error.message : String(error)}`);
    }
  };

  return (
    <div class="pad">
      <div class="pad-surface">
        {guide && <StrokeAnimation key={demoRun} kana={kana} class="pad-guide" />}
        {finished && !revealed && <AnswerOutline kana={kana} />}
        <canvas
          ref={canvasRef}
          class="pad-canvas"
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={() => {
            drawingRef.current = null;
            repaint();
          }}
        />
        {revealed && <StrokeAnimation key={demoRun} kana={kana} class="pad-reveal" />}
      </div>
      {(!revealed || notes.length > 0) && (
        <p class={`pad-feedback ${judgement && !judgement.ok ? "is-error" : ""}`} aria-live="polite">
          {feedbackText(view, finished ? "Done!" : `Stroke ${inked.length + 1} of ${kana.strokes.length}`)}
          {rejected && judgement && !judgement.ok && (
            <>
              {" "}
              <button class="link overrule" onClick={overrule}>
                That was right
              </button>
            </>
          )}
        </p>
      )}
      {children}
      <div class="pad-tools">
        {!revealed && (
          <button class="link" onClick={clear} disabled={finished}>
            Clear
          </button>
        )}
        {(guide || revealed) && <ReplayButton onClick={() => setDemoRun(demoRun + 1)} />}
        {import.meta.env.DEV && (
          <button class="link" onClick={save}>
            Save drawing
          </button>
        )}
        {import.meta.env.DEV && (
          <a class="link" href="grader.html" target="_blank" rel="noopener">
            Examples
          </a>
        )}
        {import.meta.env.DEV && GRADERS.length > 1 && (
          <select
            class="grader-pick"
            value={grader.id}
            onChange={(event) => {
              const id = event.currentTarget.value;
              saveSettings({ ...loadSettings(), grader: id });
              setGrader(graderById(id));
            }}
            title="Grader used for the next stroke (dev only)"
          >
            {GRADERS.map((g) => (
              <option value={g.id}>{g.name}</option>
            ))}
          </select>
        )}
      </div>
      {saveStatus && <p class="hint small">{saveStatus}</p>}
    </div>
  );
}
