import { chartCells, hasMarks, KANA_BY_SCRIPT, type Kana, type Script } from "../data/kana";

const SECTIONS: { label: string; keep: (kana: Kana) => boolean }[] = [
  { label: "kana", keep: (kana) => !hasMarks(kana) },
  { label: "kana with marks", keep: hasMarks },
];

type Props = {
  script: Script;
  onPick: (char: string) => void;
  // Extra class and hover text for a tile, as Home shades each kana by how well it's learned.
  tile: (kana: Kana) => { class?: string; title: string };
};

// Every kana in a script as tappable tiles in vowel columns, plain ones first, then those with ゛ or ゜.
export function KanaGrid({ script, onPick, tile }: Props) {
  return (
    <>
      {SECTIONS.map(({ label, keep }) => (
        <div key={label} class="grid" aria-label={`${script} ${label}`}>
          {chartCells(KANA_BY_SCRIPT[script].filter(keep)).map((k) => {
            if (!k) return <span class="tile-gap" aria-hidden="true" />;
            const { class: extra, title } = tile(k);
            return (
              <button class={`tile ${extra ?? ""}`} onClick={() => onPick(k.char)} title={title}>
                <span class="tile-char">{k.char}</span>
                <span class="tile-romaji">{k.romaji}</span>
              </button>
            );
          })}
        </div>
      ))}
    </>
  );
}
