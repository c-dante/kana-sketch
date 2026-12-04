import type { Deck } from "../srs/leitner";
import type { Stats } from "../stats/stats";

// lastFullReview is when a "Review all" session was last finished. It stays on this device: transfer codes don't
// carry it, so an imported profile just gets the suggestion again.
export type Profile = { deck: Deck; stats: Stats; lastFullReview?: number };

export const emptyProfile = (): Profile => ({ deck: {}, stats: {} });
