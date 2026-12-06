import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { compareVersions, parseChangelog, whatsNew, type Release } from "./changelog";

const read = (path: string) => readFileSync(new URL(path, import.meta.url), "utf8");

const releases: Release[] = [
  { version: "0.10.0", date: "2027-01-02", changes: ["c"] },
  { version: "0.2.0", date: "2026-12-05", changes: ["b"] },
  { version: "0.1.0", date: "2026-11-29", changes: ["a"] },
];

describe("changelog", () => {
  it("has a newest entry matching the package version, so a release can't ship without notes", () => {
    const { version } = JSON.parse(read("../package.json")) as { version: string };
    expect(parseChangelog(read("../CHANGELOG.md")).at(0)?.version).toBe(version);
  });

  it("lists releases newest first, each with at least one change", () => {
    const parsed = parseChangelog(read("../CHANGELOG.md"));
    for (const [i, release] of parsed.entries()) {
      expect(release.changes.length).toBeGreaterThan(0);
      if (i > 0) expect(compareVersions(release.version, parsed[i - 1]!.version)).toBeLessThan(0);
    }
  });

  it("parses headings and bullets, ignoring the intro", () => {
    const md = "# Changelog\n\nIntro text.\n- not a change\n\n## 1.2.3 - 2026-12-05\n\n- One\n- Two\n\n## 1.2.2 - 2026-12-01\n- Zero\n";
    expect(parseChangelog(md)).toEqual([
      { version: "1.2.3", date: "2026-12-05", changes: ["One", "Two"] },
      { version: "1.2.2", date: "2026-12-01", changes: ["Zero"] },
    ]);
  });

  it("rejects a malformed release heading with its line number", () => {
    expect(() => parseChangelog("# C\n## v1.2 (December)\n")).toThrow(/line 2/);
  });

  it("compares versions numerically, not as text", () => {
    expect(compareVersions("0.10.0", "0.2.0")).toBeGreaterThan(0);
    expect(compareVersions("1.0.0", "1.0.0")).toBe(0);
    expect(compareVersions("0.1.9", "0.2.0")).toBeLessThan(0);
  });

  it("shows nothing to a brand-new learner", () => {
    expect(whatsNew(releases, null, false)).toEqual([]);
  });

  it("shows the latest release to someone with progress from before versions were tracked", () => {
    expect(whatsNew(releases, null, true).map((r) => r.version)).toEqual(["0.10.0"]);
  });

  it("shows every release since the last one seen, and nothing once up to date", () => {
    expect(whatsNew(releases, "0.1.0", true).map((r) => r.version)).toEqual(["0.10.0", "0.2.0"]);
    expect(whatsNew(releases, "0.10.0", true)).toEqual([]);
  });
});
