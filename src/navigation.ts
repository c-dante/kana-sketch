import { createContext } from "preact";
import type { FeedbackDrawing } from "./feedback";

export type Overlay = { name: "settings" } | { name: "feedback"; drawing?: FeedbackDrawing };

// Opens Settings or Feedback on top of the current screen, which stays mounted underneath so practice resumes where it left off.
export const OpenOverlay = createContext<(overlay: Overlay) => void>(() => {
  throw new Error("OpenOverlay used outside App; render the component inside <App>");
});
