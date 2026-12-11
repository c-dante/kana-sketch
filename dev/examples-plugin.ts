import { mkdir, readdir, readFile, unlink, writeFile } from "node:fs/promises";
import type { IncomingMessage, ServerResponse } from "node:http";
import { join } from "node:path";
import type { Plugin } from "vite";
import { ATTEMPT_LABELS, EXAMPLES_ENDPOINT, replayAttempts, type DrawingExample, type SavedExample } from "../src/examples";

const EXAMPLES_DIR = "examples";
const MAX_BODY_BYTES = 1_000_000;

class RequestError extends Error {}

function readBody(req: IncomingMessage): Promise<string> {
  return new Promise((resolve, reject) => {
    let body = "";
    req.on("data", (chunk: Buffer) => {
      body += chunk;
      if (body.length > MAX_BODY_BYTES) reject(new RequestError(`Body exceeds ${MAX_BODY_BYTES} bytes`));
    });
    req.on("end", () => resolve(body));
    req.on("error", reject);
  });
}

function validateExample(value: unknown): Omit<DrawingExample, "id"> {
  const example = value as Partial<DrawingExample> | null;
  if (typeof example?.char !== "string" || [...example.char].length !== 1)
    throw new RequestError("Example needs a single-character `char`");
  if (!Array.isArray(example.attempts) || example.attempts.length === 0)
    throw new RequestError("Example needs at least one stroke in `attempts`; draw something first");
  if (!Array.isArray(example.references)) throw new RequestError("Example needs the sampled `references`");
  return example as Omit<DrawingExample, "id">;
}

function validateSaved(file: string, value: unknown): DrawingExample {
  const example = validateExample(value) as Partial<DrawingExample>;
  if (typeof example.id !== "number") throw new Error(`${EXAMPLES_DIR}/${file} has no numeric "id"; give it one above every other id`);
  return example as DrawingExample;
}

function exampleFileName(urlPath: string): string {
  const file = decodeURIComponent(urlPath.replace(/^\//, ""));
  if (!file.endsWith(".json") || file.includes("/") || file.includes("\\") || file.startsWith("."))
    throw new RequestError(`"${file}" is not an example file name; use a name from GET ${EXAMPLES_ENDPOINT}`);
  return file;
}

// Apply a label, note or addressed change from a PUT body, rejecting anything else with the shapes it accepts.
function applyChange(example: DrawingExample, body: Record<string, unknown>) {
  if ("addressed" in body) {
    if (typeof body.addressed !== "boolean") throw new RequestError("addressed must be true or false");
    if (body.addressed) example.addressed = true;
    else delete example.addressed;
    return;
  }
  if ("note" in body) {
    if (typeof body.note !== "string") throw new RequestError("note must be a string; send an empty string to clear it");
    example.note = body.note.trim();
    return;
  }
  const { attempt, label } = body;
  if (label !== null && !ATTEMPT_LABELS.includes(label as never))
    throw new RequestError(`Send { note }, { addressed } or { attempt, label } with label one of ${ATTEMPT_LABELS.join(", ")} or null`);
  const target = typeof attempt === "number" ? example.attempts[attempt] : undefined;
  if (!target) throw new RequestError(`attempt must be an index from 0 to ${example.attempts.length - 1}`);
  if (label === null) delete target.label;
  else target.label = label as NonNullable<typeof target.label>;
}

const sendJson = (res: ServerResponse, value: unknown) => {
  res.setHeader("Content-Type", "application/json");
  res.end(JSON.stringify(value));
};

// Dev-server endpoints to save, list, and review drawn stroke attempts in examples/ for grader tuning.
export function examplesPlugin(): Plugin {
  return {
    name: "kana-sketch-examples",
    apply: "serve",
    configureServer(server) {
      const dir = join(server.config.root, EXAMPLES_DIR);
      const write = (file: string, example: DrawingExample) =>
        writeFile(join(dir, file), JSON.stringify(example, null, 1) + "\n");

      const readAll = async (): Promise<SavedExample[]> => {
        const files = (await readdir(dir).catch(() => [])).filter((f) => f.endsWith(".json"));
        return Promise.all(
          files.map(async (file) => ({ file, example: validateSaved(file, JSON.parse(await readFile(join(dir, file), "utf8"))) })),
        );
      };
      const readOne = async (req: IncomingMessage) => {
        const file = exampleFileName(req.url ?? "");
        const text = await readFile(join(dir, file), "utf8").catch(() => {
          throw new RequestError(`No example named "${file}"; use a name from GET ${EXAMPLES_ENDPOINT}`);
        });
        return { file, example: validateSaved(file, JSON.parse(text)) };
      };

      const routes: Record<string, (req: IncomingMessage, res: ServerResponse) => Promise<void>> = {
        async POST(req, res) {
          const drawing = validateExample(JSON.parse(await readBody(req)));
          try {
            replayAttempts({ id: 0, ...drawing });
          } catch (error) {
            throw new RequestError(
              `${error instanceof Error ? error.message : error}. The page probably reloaded mid-character; clear the pad and draw it again`,
            );
          }
          const id = Math.max(0, ...(await readAll()).map((saved) => saved.example.id)) + 1;
          const file = `${new Date().toISOString().replace(/[:.]/g, "-")}-${drawing.char}.json`;
          await mkdir(dir, { recursive: true });
          await write(file, { id, ...drawing });
          sendJson(res, { file: `${EXAMPLES_DIR}/${file}` });
        },

        async GET(_req, res) {
          sendJson(res, (await readAll()).sort((a, b) => b.example.id - a.example.id));
        },

        async PUT(req, res) {
          const { file, example } = await readOne(req);
          const body = JSON.parse(await readBody(req)) as unknown;
          if (typeof body !== "object" || body === null)
            throw new RequestError("Send a JSON object: { note }, { addressed } or { attempt, label }");
          applyChange(example, body as Record<string, unknown>);
          await write(file, example);
          sendJson(res, example);
        },

        async DELETE(req, res) {
          const { file } = await readOne(req);
          await unlink(join(dir, file));
          sendJson(res, { deleted: file });
        },
      };

      server.middlewares.use(EXAMPLES_ENDPOINT, async (req, res) => {
        const route = routes[req.method ?? ""];
        if (!route) {
          res.statusCode = 405;
          return res.end(`Use ${Object.keys(routes).join(", ")} on ${EXAMPLES_ENDPOINT}`);
        }
        try {
          await route(req, res);
        } catch (error) {
          res.statusCode = error instanceof RequestError || error instanceof SyntaxError ? 400 : 500;
          res.end(error instanceof Error ? error.message : String(error));
        }
      });
    },
  };
}
