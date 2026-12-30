import { useEffect } from "preact/hooks";

const SHOWN_MS = 3000;

// A short message over the bottom of the page that goes away by itself.
export function Toast({ message, onDone }: { message: string; onDone: () => void }) {
  useEffect(() => {
    const timer = setTimeout(onDone, SHOWN_MS);
    return () => clearTimeout(timer);
  }, []);

  return (
    <p class="toast" role="status">
      {message}
    </p>
  );
}
