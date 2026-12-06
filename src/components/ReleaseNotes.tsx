import type { Release } from "../changelog";

// One release's heading and changes, shared by the what's-new popup and the changelog screen.
export function ReleaseNotes({ release }: { release: Release }) {
  return (
    <article class="release">
      <h3 class="release-title">
        {release.version} <span class="release-date">{release.date}</span>
      </h3>
      <ul>
        {release.changes.map((change) => (
          <li>{change}</li>
        ))}
      </ul>
    </article>
  );
}
