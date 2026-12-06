import { useEffect, useRef } from "preact/hooks";
import type { Release } from "../changelog";
import { ReleaseNotes } from "./ReleaseNotes";

type Props = { releases: Release[]; onClose: () => void; onChangelog: () => void };

// Popup shown on load after an update, listing the releases the learner hasn't seen yet.
export function WhatsNew({ releases, onClose, onChangelog }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    dialog.current?.showModal();
  }, []);

  return (
    <dialog ref={dialog} class="modal" aria-labelledby="whats-new-title" onClose={onClose}>
      <h2 id="whats-new-title" class="section-title">
        What's new
      </h2>
      <div class="modal-body">
        {releases.map((release) => (
          <ReleaseNotes key={release.version} release={release} />
        ))}
      </div>
      <div class="actions">
        <button class="primary" onClick={() => dialog.current?.close()}>
          Got it
        </button>
        <button
          class="link"
          onClick={() => {
            onChangelog();
            dialog.current?.close();
          }}
        >
          All changes
        </button>
      </div>
    </dialog>
  );
}
