import type { Release } from "../changelog";

// One release's heading and highlights, shared by the what's-new popup and the changelog screen, which adds details.
export function ReleaseNotes({ release, detailed = false }: { release: Release; detailed?: boolean }) {
  const details = detailed ? release.details : [];
  return (
    <article class="release">
      <h3 class="release-title">
        {release.version} <span class="release-date">{release.date}</span>
      </h3>
      {release.changes.length > 0 && (
        <ul>
          {release.changes.map((change) => (
            <li>{change}</li>
          ))}
        </ul>
      )}
      {details.length > 0 && (
        <>
          <h4 class="release-subtitle">Smaller changes</h4>
          <ul class="release-details">
            {details.map((detail) => (
              <li>{detail}</li>
            ))}
          </ul>
        </>
      )}
    </article>
  );
}
