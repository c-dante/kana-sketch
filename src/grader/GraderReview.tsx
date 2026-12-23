import { useEffect, useState } from "preact/hooks";
import { kanaFor } from "../data/kana";
import {
  deleteExample,
  listExamples,
  replayAttempts,
  updateExample,
  type DrawingExample,
  type ExampleChange,
  type SavedExample,
} from "../examples";
import { GRADERS } from "../stroke/graders";
import { AttemptCard } from "./AttemptCard";

type Load = { status: "loading" } | { status: "error"; message: string } | { status: "ready"; examples: SavedExample[] };

// Replay an example, or say why it can't be, so one broken file doesn't take the page down.
function replay(example: DrawingExample): ReturnType<typeof replayAttempts> | string {
  try {
    return replayAttempts(example);
  } catch (error) {
    return error instanceof Error ? error.message : String(error);
  }
}

const labelledCount = ({ example }: SavedExample) => example.attempts.filter((a) => a.label).length;

// How many labelled attempts across every example each grader gets right.
function GraderScores({ examples }: { examples: SavedExample[] }) {
  const labelled = examples.flatMap(({ example }) => {
    const attempts = replay(example);
    return typeof attempts === "string" ? [] : attempts.filter(({ attempt }) => attempt.label);
  });
  return (
    <ul class="grader-score hint">
      {GRADERS.map((grader) => {
        const agreed = labelled.filter(({ attempt, input }) => (grader.judge(input).ok ? "accept" : "reject") === attempt.label);
        return (
          <li title={grader.about}>
            {grader.name}: {agreed.length}/{labelled.length} labels
          </li>
        );
      })}
    </ul>
  );
}

// One saved drawing in the sidebar list.
function ExampleItem({ saved, selected, onSelect }: { saved: SavedExample; selected: boolean; onSelect: () => void }) {
  const { example } = saved;
  return (
    <button class={`example-item ${selected ? "selected" : ""}`} onClick={onSelect}>
      <span class="example-char">{example.char}</span>
      <span class="example-meta">
        <strong>#{example.id}</strong> · {example.mode} · {new Date(example.savedAt).toLocaleString()}
        <br />
        {labelledCount(saved)}/{example.attempts.length} labelled
        {example.note && <em> · “{example.note}”</em>}
      </span>
    </button>
  );
}

// Dev page for judging whether each saved stroke verdict was the right call.
export function GraderReview() {
  const [load, setLoad] = useState<Load>({ status: "loading" });
  const [selected, setSelected] = useState<string | null>(null);

  useEffect(() => {
    listExamples()
      .then((examples) => {
        setLoad({ status: "ready", examples });
        const linked = examples.find((e) => `#${e.example.id}` === location.hash);
        setSelected((linked ?? examples.find((e) => !e.example.addressed) ?? examples[0])?.file ?? null);
      })
      .catch((error: unknown) => setLoad({ status: "error", message: String(error) }));
  }, []);

  if (load.status === "loading") return <p class="hint">Loading examples…</p>;
  if (load.status === "error")
    return <p class="hint warning">Couldn't load examples ({load.message}). This page only works under pnpm dev.</p>;

  const current = load.examples.find((e) => e.file === selected);

  const select = (saved: SavedExample) => {
    setSelected(saved.file);
    history.replaceState(null, "", `#${saved.example.id}`);
  };

  const open = load.examples.filter((e) => !e.example.addressed);
  const addressed = load.examples.filter((e) => e.example.addressed);
  const item = (saved: SavedExample) => (
    <ExampleItem key={saved.file} saved={saved} selected={saved.file === selected} onSelect={() => select(saved)} />
  );

  const replayed = current ? replay(current.example) : [];

  const remove = async () => {
    if (!current || !confirm(`Delete #${current.example.id} (${current.file})? This removes the file from examples/.`)) return;
    await deleteExample(current.file);
    const rest = load.examples.filter((e) => e.file !== current.file);
    setLoad({ status: "ready", examples: rest });
    setSelected(rest.find((e) => !e.example.addressed)?.file ?? rest[0]?.file ?? null);
  };

  const update = async (change: ExampleChange) => {
    if (!current) return;
    const updated = await updateExample(current.file, change);
    setLoad({
      status: "ready",
      examples: load.examples.map((e) => (e.file === current.file ? { ...e, example: updated } : e)),
    });
  };

  return (
    <div class="grader">
      <aside class="grader-list">
        <a class="link" href="./">
          ← Back to the app
        </a>
        <h1 class="title">Grader review</h1>
        <GraderScores examples={load.examples} />
        {load.examples.length === 0 && <p class="hint">No examples yet. Use "Report grading" under the drawing pad in the app.</p>}
        {open.map(item)}
        {addressed.length > 0 && (
          <details class="addressed-list">
            <summary>Addressed · {addressed.length}</summary>
            {addressed.map(item)}
          </details>
        )}
      </aside>

      {current && (
        <main class="grader-detail">
          <header class="example-header">
            <h2 class="section-title">
              #{current.example.id} · {current.example.char} · {current.example.mode}
            </h2>
            <button
              class={current.example.addressed ? "" : "primary"}
              onClick={() => update({ addressed: !current.example.addressed })}
            >
              {current.example.addressed ? "Reopen" : "Mark addressed"}
            </button>
            <button class="link" onClick={remove}>
              Delete drawing
            </button>
          </header>
          <p class="hint small example-file">{current.file}</p>
          <label class="example-note">
            Note
            <textarea
              key={current.file}
              rows={2}
              value={current.example.note}
              placeholder="What's wrong or right with this drawing?"
              onChange={(event) => update({ note: event.currentTarget.value })}
            />
          </label>
          <p class="hint legend">
            <span class="swatch ref" /> reference <span class="swatch drawn" /> your stroke · grey strokes were already
            accepted · dots mark starts · orange marks are the grader's notes, and a dashed copy of your stroke shows a suggested nudge. Hover a grader or check for what it
            measures.
          </p>
          {typeof replayed === "string" ? (
            <p class="hint warning">Can't replay this drawing: {replayed}. Delete it; it can't be graded.</p>
          ) : (
            <div class="attempts">
              {replayed.map(({ attempt, input }, i) => (
                <AttemptCard
                  key={`${current.file}-${i}`}
                  name={`#${current.example.id}.${i + 1}`}
                  kana={kanaFor(current.example.char)}
                  attempt={attempt}
                  input={input}
                  onLabel={(label) => update({ attempt: i, label })}
                />
              ))}
            </div>
          )}
        </main>
      )}
    </div>
  );
}
