import type { Kana } from "../data/kana";
import { TRACE_SPEEDS, loadSettings } from "../settings";
import { samplePath } from "../stroke/sample";

const DRAW_SHARE = 0.85;

// `only` animates just that stroke, with no ghost of the rest, as when the pad shows which stroke comes next.
type Props = { kana: Kana; class: string; only?: number; onFinished?: () => void };

// Animated, numbered stroke order for a character; remount with a new key to replay.
export function StrokeAnimation({ kana, class: className, only, onFinished }: Props) {
  const shown = only === undefined ? kana.strokes.map((d, i) => ({ d, i })) : [{ d: kana.strokes[only]!, i: only }];
  const seconds = TRACE_SPEEDS[loadSettings().traceSpeed].secondsPerStroke;
  return (
    <svg viewBox="0 0 109 109" class={className} role="img" aria-label={`Stroke order for ${kana.char}`}>
      {only === undefined && kana.strokes.map((d) => <path d={d} class="demo-ghost" />)}
      {shown.map(({ d }, step) => (
        <path
          d={d}
          pathLength={1}
          class="demo-stroke"
          style={{ animationDelay: `${step * seconds}s`, animationDuration: `${seconds * DRAW_SHARE}s` }}
          onAnimationEnd={step === shown.length - 1 ? onFinished : undefined}
        />
      ))}
      {shown.map(({ d, i }) => {
        const start = samplePath(d)[0]!;
        return (
          <text x={start.x - 5} y={start.y - 2} class="demo-number">
            {i + 1}
          </text>
        );
      })}
    </svg>
  );
}

export function ReplayButton({ onClick }: { onClick: () => void }) {
  return (
    <button class="link" onClick={onClick}>
      Replay strokes
    </button>
  );
}
