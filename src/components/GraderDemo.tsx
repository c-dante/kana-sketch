import { useRef, useState } from "preact/hooks";
import { KANA_BY_SCRIPT, kanaFor, SCRIPT_LABELS, SCRIPTS, type Script } from "../data/kana";
import { PASS_MAX_MISTAKES } from "../screens/Review";
import { failingMistakes } from "../stats/stats";
import type { Point } from "../stroke/geometry";
import type { Grader } from "../stroke/grader";
import { DrawPad, type MistakePolicy } from "./DrawPad";
import { KanaGrid } from "./KanaGrid";
import { Tabs } from "./Tabs";

// Where each script starts: a character with a curl or lookalike strokes, where graders differ most.
const FIRST_CHAR: Record<Script, string> = { hiragana: "あ", katakana: "シ" };

const POLICIES = ["keep", "redraw"] as const satisfies readonly MistakePolicy[];

type DemoPolicy = (typeof POLICIES)[number];

const POLICY_LABELS: Record<DemoPolicy, string> = { keep: "Keep wrong strokes", redraw: "Redraw wrong strokes" };

// Any kana in the script other than the one showing.
const shuffled = (script: Script, current: string) => {
  const others = KANA_BY_SCRIPT[script].filter((k) => k.char !== current);
  return others[Math.floor(Math.random() * others.length)]!.char;
};

// A practice pad graded by `grader`, so learners can feel how strict it is before choosing it.
export function GraderDemo({ grader }: { grader: Grader }) {
  const [script, setScript] = useState<Script>("hiragana");
  const [policy, setPolicy] = useState<DemoPolicy>("keep");
  const [char, setChar] = useState(FIRST_CHAR.hiragana);
  const [picking, setPicking] = useState(false);
  const [run, setRun] = useState(0);
  const [result, setResult] = useState<{ pad: string; mistakes: number } | null>(null);
  // The sketch so far, carried into the next pad when the grader changes so both judge the same strokes.
  const inkRef = useRef<Point[][]>([]);

  const kana = kanaFor(char);
  const pad = `${grader.id}-${policy}-${kana.char}-${run}`;
  const mistakes = result?.pad === pad ? result.mistakes : null;

  const showChar = (next: string) => {
    inkRef.current = [];
    setChar(next);
    setPicking(false);
    setRun(run + 1);
  };

  const chooseScript = (next: Script) => {
    setScript(next);
    showChar(FIRST_CHAR[next]);
  };

  const choosePolicy = (next: DemoPolicy) => {
    inkRef.current = [];
    setPolicy(next);
  };

  return (
    <div class="grader-demo" data-script={script}>
      <Tabs options={SCRIPTS} labels={SCRIPT_LABELS} value={script} onChange={chooseScript} label="Demo script" />
      <Tabs options={POLICIES} labels={POLICY_LABELS} value={policy} onChange={choosePolicy} label="Wrong strokes" />
      <DrawPad
        key={pad}
        kana={kana}
        guide
        grader={grader}
        mistakes={policy}
        initialInk={inkRef.current}
        onInk={(strokes) => {
          inkRef.current = strokes;
          if (strokes.length < kana.strokes.length) setResult(null);
        }}
        onDone={(tally) => setResult({ pad, mistakes: failingMistakes(tally) })}
      >
        {mistakes !== null && (
          <p class={`verdict ${mistakes <= PASS_MAX_MISTAKES ? "good" : "bad"}`}>
            {mistakes <= PASS_MAX_MISTAKES ? "This would pass" : "This would fail"} with {grader.name}: {mistakes}{" "}
            {mistakes === 1 ? "mistake" : "mistakes"}.
          </p>
        )}
      </DrawPad>
      <div class="actions">
        <button aria-expanded={picking} onClick={() => setPicking(!picking)}>
          {picking ? "Close" : "Choose character"}
        </button>
        <button onClick={() => showChar(shuffled(script, char))}>Shuffle</button>
      </div>
      {picking && (
        <KanaGrid
          script={script}
          onPick={showChar}
          tile={(k) => ({ class: k.char === char ? "selected" : "", title: `Try ${k.romaji}` })}
        />
      )}
    </div>
  );
}
