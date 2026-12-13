import type { Kana } from "../data/kana";
import type { AttemptLabel, StrokeAttempt } from "../examples";
import type { Point } from "../stroke/geometry";
import type { Figure, Grader, Judgement, StrokeInput } from "../stroke/grader";
import { GRADERS } from "../stroke/graders";
import { applyFix, markPath } from "../stroke/marks";

const UNITS = 109;

const polyline = (points: Point[]) => points.map((p, i) => `${i ? "L" : "M"}${p.x.toFixed(1)},${p.y.toFixed(1)}`).join("");

const verdictOf = (judgement: Judgement) => (judgement.ok ? "ok" : judgement.reason);

function FigureView({ figure }: { figure: Figure }) {
  return (
    <figure>
      <svg viewBox={`0 0 ${UNITS} ${UNITS}`} class="attempt-svg">
        {figure.shapes.map((shape) =>
          shape.kind === "line" ? (
            <path d={polyline(shape.points)} class={`g-${shape.role}`} />
          ) : (
            <circle cx={shape.at.x} cy={shape.at.y} r="2.2" class={`g-${shape.role}-start`} />
          ),
        )}
      </svg>
      <figcaption>{figure.caption}</figcaption>
    </figure>
  );
}

// One grader's take on an attempt: its verdict and circles on the grid, its own diagrams, and every check.
function GraderSection({ grader, kana, attempt, input }: { grader: Grader; kana: Kana; attempt: StrokeAttempt; input: StrokeInput }) {
  const judgement = grader.judge(input);
  const { checks, figures } = grader.inspect(input);
  const agrees = attempt.label ? (judgement.ok ? "accept" : "reject") === attempt.label : null;
  return (
    <section class="grader-section">
      <header class="attempt-header">
        <strong title={grader.about}>{grader.name}</strong>
        <span class={`verdict-chip ${agrees === null ? "" : agrees ? "good" : "bad"}`}>{verdictOf(judgement)}</span>
      </header>
      {judgement.notes.length > 0 && <p class="hint small">{judgement.notes.map((n) => n.message).join(" ")}</p>}
      <div class="attempt-views">
        <figure>
          <svg viewBox={`0 0 ${UNITS} ${UNITS}`} class="attempt-svg">
            {kana.strokes.map((d) => (
              <path d={d} class="g-other" />
            ))}
            <path d={kana.strokes[attempt.expectedStroke]} class="g-reference" />
            {input.accepted.map((points) => (
              <path d={polyline(points)} class="g-accepted" />
            ))}
            <path d={polyline(input.drawn)} class="g-drawn" />
            <circle cx={input.drawn[0]!.x} cy={input.drawn[0]!.y} r="2.2" class="g-drawn-start" />
            {judgement.notes.map(({ fix }) => (fix ? <path d={polyline(applyFix(input.drawn, fix))} class="g-ghost" /> : null))}
            {judgement.notes.map(({ mark }) => (mark ? <path d={markPath(mark)} class={`g-mark ${judgement.ok ? "" : "bad"}`} /> : null))}
          </svg>
          <figcaption>On the grid</figcaption>
        </figure>
        {figures.map((figure) => (
          <FigureView figure={figure} />
        ))}
      </div>
      <table class="checks">
        <tbody>
          {checks.map((c) => (
            <tr class={c.passed ? "pass" : "fail"} title={c.about}>
              <td>{c.passed ? "✓" : "✗"}</td>
              <td>{c.label}</td>
              <td class="num">{c.value}</td>
              <td class="limit">{c.limit}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}

type Props = {
  name: string;
  kana: Kana;
  attempt: StrokeAttempt;
  input: StrokeInput;
  onLabel: (label: AttemptLabel | null) => void;
};

// One saved stroke attempt: what each grader makes of it, and your call on whether it should pass.
export function AttemptCard({ name, kana, attempt, input, onLabel }: Props) {
  const toggle = (label: AttemptLabel) => onLabel(attempt.label === label ? null : label);
  return (
    <article class={`attempt ${attempt.label ?? ""}`}>
      <header class="attempt-header">
        <strong>
          {name} · stroke {attempt.expectedStroke + 1}
        </strong>
        <span class="verdict-chip">
          saved: {attempt.verdict}
          {attempt.grader && ` (${attempt.grader})`}
          {attempt.overruled && " · you said it was right"}
          {attempt.kept && " · left in place on the demo pad"}
        </span>
      </header>
      <div class="actions">
        <button class={attempt.label === "accept" ? "primary" : ""} onClick={() => toggle("accept")}>
          Should accept
        </button>
        <button class={attempt.label === "reject" ? "primary" : ""} onClick={() => toggle("reject")}>
          Should reject
        </button>
      </div>
      {GRADERS.map((grader) => (
        <GraderSection grader={grader} kana={kana} attempt={attempt} input={input} />
      ))}
    </article>
  );
}
