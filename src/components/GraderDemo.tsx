import { useRef, useState } from "preact/hooks";
import { kanaFor, SCRIPT_LABELS, SCRIPTS, type Script } from "../data/kana";
import { PASS_MAX_MISTAKES } from "../screens/Review";
import { totalMistakes } from "../stats/stats";
import type { Point } from "../stroke/geometry";
import type { Grader } from "../stroke/grader";
import { DrawPad } from "./DrawPad";
import { Tabs } from "./Tabs";

// Characters with curls, short ticks and lookalikes, where graders differ most.
const DEMO_CHARS: Record<Script, string[]> = {
  hiragana: ["あ", "ね", "き", "ふ", "を"],
  katakana: ["シ", "ツ", "ソ", "ン", "ヲ"],
};

// A practice pad graded by `grader`, so learners can feel how strict it is before choosing it.
export function GraderDemo({ grader }: { grader: Grader }) {
  const [script, setScript] = useState<Script>("hiragana");
  const [index, setIndex] = useState(0);
  const [run, setRun] = useState(0);
  const [result, setResult] = useState<{ pad: string; mistakes: number } | null>(null);
  // The sketch so far, carried into the next pad when the grader changes so both judge the same strokes.
  const inkRef = useRef<Point[][]>([]);

  const chars = DEMO_CHARS[script];
  const kana = kanaFor(chars[index % chars.length]!);
  const pad = `${grader.id}-${kana.char}-${run}`;
  const mistakes = result?.pad === pad ? result.mistakes : null;

  const showChar = (nextIndex: number) => {
    inkRef.current = [];
    setIndex(nextIndex);
    setRun(run + 1);
  };

  const chooseScript = (next: Script) => {
    setScript(next);
    showChar(0);
  };

  return (
    <div class="grader-demo" data-script={script}>
      <Tabs options={SCRIPTS} labels={SCRIPT_LABELS} value={script} onChange={chooseScript} label="Demo script" />
      <DrawPad
        key={pad}
        kana={kana}
        guide
        grader={grader}
        mistakes="keep"
        initialInk={inkRef.current}
        onInk={(strokes) => {
          inkRef.current = strokes;
          if (strokes.length < kana.strokes.length) setResult(null);
        }}
        onDone={(tally) => setResult({ pad, mistakes: totalMistakes(tally) })}
      >
        {mistakes !== null && (
          <p class={`verdict ${mistakes <= PASS_MAX_MISTAKES ? "good" : "bad"}`}>
            {mistakes <= PASS_MAX_MISTAKES ? "This would pass" : "This would fail"} with {grader.name}: {mistakes}{" "}
            {mistakes === 1 ? "mistake" : "mistakes"}.
          </p>
        )}
      </DrawPad>
      <div class="actions">
        <button onClick={() => showChar(index + 1)}>Another character</button>
      </div>
    </div>
  );
}
