import { SCRIPT_LABELS, SCRIPTS, type Script } from "./data/kana";
import { CATEGORIES, type Category, type PhraseFilter } from "./quiz/phrases";

export type Page = Script | "phrases";

export const PAGES: Page[] = [...SCRIPTS, "phrases"];

export const PAGE_LABELS: Record<Page, string> = { ...SCRIPT_LABELS, phrases: "Phrases" };

export const PHRASE_FILTERS: PhraseFilter[] = ["all", ...(Object.keys(CATEGORIES) as Category[])];

// A choice remembered on this device: the saved one, or `fallback` when it's missing or no longer an option.
function remembered<T extends string>(key: string, options: readonly T[], fallback: T) {
  return {
    load(): T {
      try {
        const saved = localStorage.getItem(key);
        return options.includes(saved as T) ? (saved as T) : fallback;
      } catch {
        return fallback;
      }
    },
    save(value: T) {
      if (!options.includes(value)) throw new Error(`Unknown choice "${value}" for ${key}; use one of ${options.join(", ")}`);
      localStorage.setItem(key, value);
    },
  };
}

// The Home tab open when the app was last used, or hiragana.
export const openPage = remembered<Page>("kana-sketch:page:v1", PAGES, "hiragana");

// The phrase category picked on the Phrases tab, or every phrase.
export const phraseFilter = remembered<PhraseFilter>("kana-sketch:phrase-filter:v1", PHRASE_FILTERS, "all");
