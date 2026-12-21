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
  preview: { host: true, allowedHosts: ["cachy-box.local"] },
  test: { environment: "node", exclude: [...configDefaults.exclude, "kana-sketch-feedback/**"] },
});
