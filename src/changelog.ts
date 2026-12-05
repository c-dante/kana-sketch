export type Release = { version: string; date: string; changes: string[] };

const HEADING = /^## (\d+\.\d+\.\d+) - (\d{4}-\d{2}-\d{2})$/;

// Read CHANGELOG.md: each release is a "## X.Y.Z - YYYY-MM-DD" heading followed by "- " bullets.
export function parseChangelog(markdown: string): Release[] {
  const releases: Release[] = [];
  for (const [i, line] of markdown.split("\n").entries()) {
    if (line.startsWith("## ")) {
      const match = HEADING.exec(line);
      if (!match) throw new Error(`CHANGELOG.md line ${i + 1}: write release headings as "## 1.2.3 - 2026-12-05"`);
      releases.push({ version: match[1]!, date: match[2]!, changes: [] });
    } else if (line.startsWith("- ") && releases.length) {
      releases.at(-1)!.changes.push(line.slice(2).trim());
    }
  }
  return releases;
}

// Negative when a is older than b, positive when newer, 0 when equal.
export function compareVersions(a: string, b: string): number {
  const [pa, pb] = [a, b].map((v) => v.split(".").map(Number));
  for (let i = 0; i < 3; i++) {
    const diff = (pa![i] ?? 0) - (pb![i] ?? 0);
    if (diff) return diff;
  }
  return 0;
}

// Releases to show on load. A brand-new learner sees none. Someone who used the app before versions were tracked
// sees the latest release. Everyone else sees each release newer than the last version they saw.
export function whatsNew(releases: Release[], lastSeen: string | null, hasProgress: boolean): Release[] {
  if (lastSeen === null) return hasProgress ? releases.slice(0, 1) : [];
  return releases.filter((r) => compareVersions(r.version, lastSeen) > 0);
}
