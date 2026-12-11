import type { ComponentChildren } from "preact";
import { useEffect, useMemo, useRef, useState } from "preact/hooks";
import type { Kana } from "../data/kana";
import { saveExample, type StrokeAttempt } from "../examples";
import { emptyTally, type MistakeTally } from "../stats/stats";
import type { Point } from "../stroke/geometry";
import type { Judgement } from "../stroke/grader";
import { GRADERS, activeGrader, chooseGrader } from "../stroke/graders";
import { samplePath } from "../stroke/sample";
import { ReplayButton, StrokeAnimation } from "./StrokeDemo";

const UNITS = 109;
const INK_WIDTH = 4;
const FAILS_BEFORE_HINT = 2;
const MIN_POINTS = 3;

const COLORS = {
  grid: "#e4dccd",
  hint: "#f0a35e",
  ink: "#2b2622",
  rejected: "rgba(205, 70, 70, 0.55)",
  markRejected: "rgba(205, 70, 70, 0.9)",
  markNote: "rgba(232, 140, 50, 0.9)",
};

type View = { inked: Point[][]; rejected: Point[] | null; judgement: Judgement | null; showHint: boolean };

type Props = {
  kana: Kana;
  guide: boolean;
  revealed?: boolean;
  onDone: (mistakes: MistakeTally) => void;
  children?: ComponentChildren;
};

function strokePolyline(ctx: CanvasRenderingContext2D, points: Point[], color: string) {
  ctx.strokeStyle = color;
  ctx.beginPath();
  points.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
  ctx.stroke();
}

function paint(canvas: HTMLCanvasElement, kana: Kana, view: View, drawing: Point[] | null) {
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

  if (!view.judgement || drawing) return;
  ctx.strokeStyle = view.judgement.ok ? COLORS.markNote : COLORS.markRejected;
  ctx.lineWidth = 1.2;
  ctx.setLineDash([3, 2]);
  for (const { mark } of view.judgement.notes) {
    if (!mark) continue;
    ctx.beginPath();
    ctx.arc(mark.at.x, mark.at.y, mark.radius, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.setLineDash([]);
}

function feedbackText(judgement: Judgement | null, progress: string): string {
  const notes = judgement?.notes.map((n) => n.message).join(" ");
  if (!judgement || !notes) return progress;
  return judgement.ok ? `${progress} · ${notes}` : notes;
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
  const [grader, setGrader] = useState(activeGrader);
  const [demoRun, setDemoRun] = useState(0);
  const [saveStatus, setSaveStatus] = useState<string | null>(null);
  const attemptsRef = useRef<StrokeAttempt[]>([]);

  const references = useMemo(() => kana.strokes.map(samplePath), [kana]);
  const finished = inked.length === kana.strokes.length;
  const locked = finished || revealed;
  const view: View = { inked, rejected, judgement, showHint: !locked && (guide || failsOnStroke >= FAILS_BEFORE_HINT) };
  const viewRef = useRef(view);
  viewRef.current = view;

  const repaint = () => {
    if (canvasRef.current) paint(canvasRef.current, kana, viewRef.current, drawingRef.current);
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

  useEffect(repaint, [inked, rejected, judgement, view.showHint, kana]);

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
    if (result.ok) {
      const nowInked = [...inked, drawn];
      setInked(nowInked);
      setFailsOnStroke(0);
      if (nowInked.length === kana.strokes.length) onDone(mistakes);
      return;
    }
    setMistakes({ ...mistakes, [result.reason]: mistakes[result.reason] + 1 });
    setFailsOnStroke(failsOnStroke + 1);
    setRejected(drawn);
  };

  const clear = () => {
    attemptsRef.current = [];
    setInked([]);
    setRejected(null);
    setFailsOnStroke(0);
    setJudgement(null);
    setSaveStatus(null);
  };

  const save = async () => {
    if (attemptsRef.current.length === 0) return setSaveStatus("Draw something before saving.");
    const note = prompt("What's wrong with this grading? (optional)") ?? "";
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
      {!revealed && (
        <p class={`pad-feedback ${judgement && !judgement.ok ? "is-error" : ""}`} aria-live="polite">
          {feedbackText(judgement, finished ? "Done!" : `Stroke ${inked.length + 1} of ${kana.strokes.length}`)}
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
        {import.meta.env.DEV && GRADERS.length > 1 && (
          <select
            class="grader-pick"
            value={grader.id}
            onChange={(event) => setGrader(chooseGrader(event.currentTarget.value))}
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
