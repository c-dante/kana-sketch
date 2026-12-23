import { execFileSync } from "node:child_process";
import { existsSync } from "node:fs";
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { addExample, EXAMPLES_DIR, readExamples, replayError } from "../dev/examples-store.ts";

const WORKER_DIR = "kana-sketch-feedback";
const FEEDBACK_DIR = "feedback";
const USAGE = `Usage: pnpm feedback <list|show <key>|pull|clear> [--local]

  list        Reports in the Worker's KV, newest first, with today's count
  show <key>  One report's full JSON
  pull        Save every report to ${FEEDBACK_DIR}/ and add reported drawings to ${EXAMPLES_DIR}/
  clear       Delete reports from KV that pull has already saved to ${FEEDBACK_DIR}/

  --local     Use the KV of \`npm run dev\` in ${WORKER_DIR}/ instead of the deployed Worker`;

const [command, ...rest] = process.argv.slice(2);
const where = rest.includes("--local") ? "--local" : "--remote";
const [keyArg] = rest.filter((arg) => !arg.startsWith("--"));

// Run a wrangler kv command against the feedback KV from the private Worker checkout, returning its stdout.
function wrangler(...args) {
  try {
    return execFileSync("npx", ["wrangler", "kv", ...args, "--binding", "FEEDBACK", where], {
      cwd: WORKER_DIR,
      encoding: "utf8",
      stdio: ["ignore", "pipe", "pipe"],
    });
  } catch (error) {
    const hint = where === "--remote" ? `run \`npx wrangler login\` in ${WORKER_DIR}/ if you aren't logged in` : "start the Worker once with `npm run dev`";
    throw new Error(`wrangler kv ${args.slice(0, 2).join(" ")} failed; ${hint}.\n${error.stderr ?? error.message}`);
  }
}

// Every stored report's key and metadata, oldest first. Reports from before inboxes have no prefix but do have a kind;
// bucket: and day: keys are counters, not reports.
const reportKeys = () =>
  JSON.parse(wrangler("key", "list"))
    .filter((key) => !/^(bucket|day):/.test(key.name) && (key.name.startsWith("inbox:") || key.metadata?.kind))
    .sort((a, b) => (a.metadata?.createdAt ?? a.name).localeCompare(b.metadata?.createdAt ?? b.name));

const fileFor = (key) => join(FEEDBACK_DIR, `${key.replace(/[^A-Za-z0-9-]/g, "_")}.json`);

async function list() {
  const keys = reportKeys().reverse();
  const today = JSON.parse(wrangler("key", "list", "--prefix", `day:${new Date().toISOString().slice(0, 10)}`)).length
    ? wrangler("key", "get", `day:${new Date().toISOString().slice(0, 10)}`).trim()
    : "0";
  for (const { name, metadata = {} } of keys) {
    const saved = existsSync(fileFor(name)) ? "saved" : "     ";
    console.log(`${metadata.createdAt ?? "?".padEnd(24)}  ${saved}  ${(metadata.kind ?? "?").padEnd(5)}  ${metadata.char ?? " "}  ${name}`);
  }
  console.log(`\n${keys.length} report${keys.length === 1 ? "" : "s"} in KV; ${Number(today) || 0} stored today. \`pnpm feedback show <key>\` prints one.`);
}

async function show(key) {
  if (!key) throw new Error("Name the key to show, e.g. `pnpm feedback show inbox:…`; `pnpm feedback list` prints them.");
  console.log(JSON.stringify(JSON.parse(wrangler("key", "get", key)), null, 2));
}

async function pull() {
  await mkdir(FEEDBACK_DIR, { recursive: true });
  const examples = new Set((await readExamples(EXAMPLES_DIR)).map(({ example }) => example.source).filter(Boolean));
  let saved = 0;
  let drawings = 0;
  for (const { name } of reportKeys()) {
    if (existsSync(fileFor(name))) continue;
    const report = JSON.parse(wrangler("key", "get", name));
    await writeFile(fileFor(name), JSON.stringify({ key: name, ...report }, null, 2) + "\n");
    saved++;
    if (!report.drawing || examples.has(`feedback:${name}`)) continue;
    const { char, mode, attempts, references } = report.drawing;
    const example = { char, mode, attempts, references, note: report.message, savedAt: report.createdAt, source: `feedback:${name}` };
    const problem = replayError(example);
    if (problem) {
      console.warn(`${name}: saved, but its drawing can't be replayed as an example (${problem})`);
      continue;
    }
    console.log(`${name} → ${EXAMPLES_DIR}/${await addExample(EXAMPLES_DIR, example)}`);
    drawings++;
  }
  console.log(`Saved ${saved} new report${saved === 1 ? "" : "s"} to ${FEEDBACK_DIR}/ and ${drawings} drawing${drawings === 1 ? "" : "s"} to ${EXAMPLES_DIR}/.`);
  if (drawings) console.log("Open /grader.html under pnpm dev to review the drawings.");
}

async function clear() {
  const keys = reportKeys().map(({ name }) => name);
  const pulled = keys.filter((name) => existsSync(fileFor(name)));
  if (pulled.length < keys.length) console.log(`Keeping ${keys.length - pulled.length} report(s) not pulled yet; run \`pnpm feedback pull\` first to clear them too.`);
  if (pulled.length === 0) return console.log("Nothing to clear.");
  for (const name of pulled) JSON.parse(await readFile(fileFor(name), "utf8"));
  const list = join(tmpdir(), `kana-sketch-clear-${process.pid}.json`);
  await writeFile(list, JSON.stringify(pulled));
  try {
    wrangler("bulk", "delete", list, "--force");
  } finally {
    await rm(list);
  }
  console.log(`Deleted ${pulled.length} pulled report${pulled.length === 1 ? "" : "s"} from KV.`);
}

const COMMANDS = { list, show, pull, clear };

if (!COMMANDS[command]) {
  console.error(USAGE);
  process.exit(1);
}
if (!existsSync(WORKER_DIR)) {
  console.error(`No ${WORKER_DIR}/ here; clone the private feedback Worker repo into it.`);
  process.exit(1);
}
await COMMANDS[command](keyArg);
