import type { Deck } from "../srs/leitner";
import type { Stats } from "../stats/stats";

// lastFullReview is when a "Review all" session was last finished.
export type Profile = { deck: Deck; stats: Stats; lastFullReview?: number };

export const emptyProfile = (): Profile => ({ deck: {}, stats: {} });
