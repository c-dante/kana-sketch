import { mkdir, writeFile } from "node:fs/promises";
import type { ServerResponse } from "node:http";
import { join } from "node:path";
import type { Plugin } from "vite";
import { FEEDBACK_LIMITS, FEEDBACK_PATH, validateFeedback } from "../src/feedback.ts";
import { addExample, EXAMPLES_DIR, replayError } from "./examples-store.ts";
import { readBody, RequestError } from "./http.ts";

const FEEDBACK_DIR = "feedback";

const sendError = (res: ServerResponse, status: number, error: string) => {
  res.statusCode = status;
  res.setHeader("Content-Type", "application/json");
  res.end(JSON.stringify({ error }));
};

// Dev-server stand-in for the feedback Worker: same request and responses, with each report saved as a file in feedback/
// and any attached drawing added to examples/ for the grader tools.
export function feedbackPlugin(): Plugin {
  return {
    name: "kana-sketch-feedback",
    apply: "serve",
    configureServer(server) {
      const dir = join(server.config.root, FEEDBACK_DIR);
      const examplesDir = join(server.config.root, EXAMPLES_DIR);

      server.middlewares.use(FEEDBACK_PATH, async (req, res) => {
        if (req.method !== "POST") return sendError(res, 405, `POST to ${FEEDBACK_PATH}`);
        try {
          const body = await readBody(req, FEEDBACK_LIMITS.body);
          const parsed = await Promise.resolve()
            .then(() => JSON.parse(body) as unknown)
            .catch(() => {
              throw new RequestError("Body must be JSON");
            });
          const result = validateFeedback(parsed);
          if (!result.ok) throw new RequestError(result.error);
          const createdAt = new Date().toISOString();
          const { session: _session, ...feedback } = result.feedback;
          const { drawing, message } = feedback;
          const unreplayable = drawing && replayError({ ...drawing, note: message, savedAt: createdAt });
          if (unreplayable) throw new RequestError(`drawing can't be replayed: ${unreplayable}`);
          await mkdir(dir, { recursive: true });
          const file = `${createdAt.replace(/[:.]/g, "-")}-${feedback.kind}.json`;
          await writeFile(join(dir, file), JSON.stringify({ createdAt, ...feedback }, null, 2) + "\n");
          server.config.logger.info(`Feedback saved to ${FEEDBACK_DIR}/${file}`);
          if (drawing) {
            const example = await addExample(examplesDir, { ...drawing, note: message, savedAt: createdAt, source: `feedback:${file}` });
            server.config.logger.info(`Its drawing was added to ${EXAMPLES_DIR}/${example}`);
          }
          res.statusCode = 204;
          res.end();
        } catch (error) {
          if (error instanceof RequestError) return sendError(res, error.status, error.message);
          sendError(res, 500, error instanceof Error ? error.message : String(error));
        }
      });
    },
  };
}
