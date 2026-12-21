import { execFileSync } from "node:child_process";
import { existsSync } from "node:fs";
import { addExample, EXAMPLES_DIR, readExamples, replayError } from "../dev/examples-store.ts";

const WORKER_DIR = "kana-sketch-feedback";

// Run wrangler against the production feedback KV from the private Worker checkout, returning its stdout.
function wrangler(...args) {
  try {
    return execFileSync("npx", ["wrangler", "kv", "key", ...args, "--binding", "FEEDBACK", "--remote"], {
      cwd: WORKER_DIR,
      encoding: "utf8",
      stdio: ["ignore", "pipe", "pipe"],
    });
  } catch (error) {
    throw new Error(`wrangler kv key ${args[0]} failed; run \`npx wrangler login\` in ${WORKER_DIR}/ if you aren't logged in.\n${error.stderr ?? error.message}`);
  }
}

if (!existsSync(WORKER_DIR)) {
  console.error(`No ${WORKER_DIR}/ here; clone the private feedback Worker repo into it to pull reports.`);
  process.exit(1);
}

const pulled = new Set((await readExamples(EXAMPLES_DIR)).map(({ example }) => example.source).filter(Boolean));
const keys = JSON.parse(wrangler("list")).filter((key) => key.metadata?.char && !pulled.has(`feedback:${key.name}`));

let added = 0;
for (const { name } of keys) {
  const report = JSON.parse(wrangler("get", name));
  const { char, mode, attempts, references } = report.drawing;
  const note = [report.message, report.contact && `(contact: ${report.contact})`].filter(Boolean).join(" ");
  const example = { char, mode, attempts, references, note, savedAt: report.createdAt, source: `feedback:${name}` };
  const problem = replayError(example);
  if (problem) {
    console.warn(`Skipped ${name}: its drawing can't be replayed (${problem})`);
    continue;
  }
  console.log(`${name} → ${EXAMPLES_DIR}/${await addExample(EXAMPLES_DIR, example)}`);
  added++;
}
console.log(`Added ${added} reported drawing${added === 1 ? "" : "s"} to ${EXAMPLES_DIR}/; open /grader.html under pnpm dev to review them.`);
