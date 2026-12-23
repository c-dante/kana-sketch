/// <reference types="vitest/config" />
import { defineConfig } from "vite";
import { configDefaults } from "vitest/config";
import preact from "@preact/preset-vite";
import { examplesPlugin } from "./dev/examples-plugin.ts";
import { feedbackPlugin } from "./dev/feedback-plugin.ts";
import { execSync } from "node:child_process";
import { readFileSync } from "node:fs";

const { version } = JSON.parse(readFileSync(new URL("./package.json", import.meta.url), "utf8")) as { version: string };

// Short commit hash for the version line, so a bug report says exactly which build it came from.
function commit(): string {
  try {
    return execSync("git rev-parse --short HEAD", { stdio: ["ignore", "pipe", "ignore"] }).toString().trim();
  } catch {
    return "unknown";
  }
}

export default defineConfig({
  base: "./",
  plugins: [preact(), examplesPlugin(), feedbackPlugin()],
  define: { __APP_VERSION__: JSON.stringify(version), __APP_COMMIT__: JSON.stringify(commit()) },
  server: { host: true, allowedHosts: ["cachy-box.local"] },
  // `pnpm preview:feedback` builds the app to post to its own origin, and this hands those posts to the local Worker.
  preview: { host: true, allowedHosts: ["cachy-box.local"], proxy: { "/feedback": "http://localhost:8787" } },
  test: { environment: "node", exclude: [...configDefaults.exclude, "kana-sketch-feedback/**"] },
});
