import type { Kana } from "../data/kana";
import { TRACE_SPEEDS, loadSettings } from "../settings";
import { samplePath } from "../stroke/sample";

const DRAW_SHARE = 0.85;

type Props = { kana: Kana; class: string; onFinished?: () => void };

// Animated, numbered stroke order for a character; remount with a new key to replay.
export function StrokeAnimation({ kana, class: className, onFinished }: Props) {
  const last = kana.strokes.length - 1;
  const seconds = TRACE_SPEEDS[loadSettings().traceSpeed].secondsPerStroke;
  return (
    <svg viewBox="0 0 109 109" class={className} role="img" aria-label={`Stroke order for ${kana.char}`}>
      {kana.strokes.map((d) => (
        <path d={d} class="demo-ghost" />
      ))}
      {kana.strokes.map((d, i) => (
        <path
          d={d}
          pathLength={1}
          class="demo-stroke"
          style={{ animationDelay: `${i * seconds}s`, animationDuration: `${seconds * DRAW_SHARE}s` }}
          onAnimationEnd={i === last ? onFinished : undefined}
        />
      ))}
      {kana.strokes.map((d, i) => {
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
