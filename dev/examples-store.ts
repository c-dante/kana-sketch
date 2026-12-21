import { mkdir, readdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { replayAttempts, type DrawingExample } from "../src/examples.ts";

export const EXAMPLES_DIR = "examples";

// Why the grader tools couldn't replay a drawing's attempts in order, or null when they can.
export function replayError(drawing: Omit<DrawingExample, "id">): string | null {
  try {
    replayAttempts({ id: 0, ...drawing });
    return null;
  } catch (error) {
    return error instanceof Error ? error.message : String(error);
  }
}

// Every saved example in the folder, parsed, with its file name.
export async function readExamples(dir: string): Promise<{ file: string; example: DrawingExample }[]> {
  const files = (await readdir(dir).catch(() => [])).filter((f) => f.endsWith(".json"));
  return Promise.all(files.map(async (file) => ({ file, example: JSON.parse(await readFile(join(dir, file), "utf8")) as DrawingExample })));
}

export const writeExample = (dir: string, file: string, example: DrawingExample) =>
  writeFile(join(dir, file), JSON.stringify(example, null, 1) + "\n");

// Save a drawing under the next id above every existing one, returning its file name.
export async function addExample(dir: string, drawing: Omit<DrawingExample, "id">): Promise<string> {
  const id = Math.max(0, ...(await readExamples(dir)).map(({ example }) => example.id)) + 1;
  const file = `${drawing.savedAt.replace(/[:.]/g, "-")}-${drawing.char}.json`;
  await mkdir(dir, { recursive: true });
  await writeExample(dir, file, { id, ...drawing });
  return file;
}
