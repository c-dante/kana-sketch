import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { compareVersions } from "../src/changelog.ts";

// Fail unless package.json's version is newer than on the base branch; pnpm check already ties CHANGELOG.md to it.
const [base = "origin/main"] = process.argv.slice(2);

function versionAt(ref) {
  try {
    return JSON.parse(execFileSync("git", ["show", `${ref}:package.json`], { encoding: "utf8" })).version;
  } catch {
    throw new Error(`Can't read package.json at ${base}; run git fetch origin first`);
  }
}

try {
  const current = JSON.parse(readFileSync("package.json", "utf8")).version;
  const previous = versionAt(base);
  if (compareVersions(current, previous) <= 0)
    throw new Error(
      `Version ${current} isn't newer than ${previous} on ${base}. Bump version in package.json and add a matching ` +
        `entry at the top of CHANGELOG.md, written for learners.`,
    );
  console.log(`Release ${previous} → ${current}`);
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
}
