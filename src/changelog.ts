// changes are the new features the what's-new popup shows for a feature release; details are smaller adjustments. The
// changelog screen shows both, for every release.
export type Release = { version: string; date: string; changes: string[]; details: string[] };

const HEADING = /^## (\d+\.\d+\.\d+) - (\d{4}-\d{2}-\d{2})$/;
const DETAILS = "### Details";

// Read CHANGELOG.md: each release is a "## X.Y.Z - YYYY-MM-DD" heading, "- " bullets (indented lines continue one),
// then optionally a "### Details" heading and more bullets.
export function parseChangelog(markdown: string): Release[] {
  const releases: Release[] = [];
  let section: string[] | null = null;
  let bullet: number | null = null;
  for (const [i, line] of markdown.split("\n").entries()) {
    const fail = (fix: string) => new Error(`CHANGELOG.md line ${i + 1}: ${fix}`);
    if (line.startsWith("## ")) {
      const match = HEADING.exec(line);
      if (!match) throw fail(`write release headings as "## 1.2.3 - 2026-12-05"`);
      const release: Release = { version: match[1]!, date: match[2]!, changes: [], details: [] };
      releases.push(release);
      section = release.changes;
      bullet = null;
    } else if (line.startsWith("### ") && section) {
      if (line.trim() !== DETAILS) throw fail(`the only section a release can have is "${DETAILS}"`);
      section = releases.at(-1)!.details;
      bullet = null;
    } else if (line.startsWith("- ") && section) {
      bullet = section.push(line.slice(2).trim()) - 1;
    } else if (/^\s+\S/.test(line) && section && bullet !== null) {
      section[bullet] = `${section[bullet]} ${line.trim()}`;
    } else {
      bullet = null;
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

const isPatch = ({ version }: Release) => !version.endsWith(".0");

// Releases to show on load, counting only feature releases (X.Y.0) with highlights. A brand-new learner sees none.
// Someone who used the app before versions were tracked sees the latest. Everyone else sees each one newer than the
// last version they saw.
export function whatsNew(releases: Release[], lastSeen: string | null, hasProgress: boolean): Release[] {
  const highlighted = releases.filter((r) => !isPatch(r) && r.changes.length > 0);
  if (lastSeen === null) return hasProgress ? highlighted.slice(0, 1) : [];
  return highlighted.filter((r) => compareVersions(r.version, lastSeen) > 0);
}
