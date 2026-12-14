import type { Deck } from "../srs/leitner";
import type { Stats } from "../stats/stats";

// lastFullReview is when the removed "Review all" was last finished; no longer set, but kept so old saves and transfer codes round-trip.
export type Profile = { deck: Deck; stats: Stats; lastFullReview?: number };

export const emptyProfile = (): Profile => ({ deck: {}, stats: {} });
