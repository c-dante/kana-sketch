import { SCRIPT_LABELS, SCRIPTS, type Script } from "./data/kana";

export type Page = Script | "phrases";

export const PAGES: Page[] = [...SCRIPTS, "phrases"];

export const PAGE_LABELS: Record<Page, string> = { ...SCRIPT_LABELS, phrases: "Phrases" };

const KEY = "kana-sketch:page:v1";

const isPage = (value: unknown): value is Page => PAGES.includes(value as Page);

// The Home tab open when the app was last used, or hiragana.
export function loadPage(): Page {
  try {
    const saved = localStorage.getItem(KEY);
    return isPage(saved) ? saved : "hiragana";
  } catch {
    return "hiragana";
  }
}

export function savePage(page: Page) {
  if (!isPage(page)) throw new Error(`Unknown page "${page}"; use one of ${PAGES.join(", ")}`);
  localStorage.setItem(KEY, page);
}
