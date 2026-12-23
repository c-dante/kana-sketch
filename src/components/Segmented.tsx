type Props<K extends string> = {
  label: string;
  options: Record<K, string | { label: string }>;
  value: K | null;
  onChange: (value: K) => void;
  disabled?: (key: K) => boolean;
};

// A compact row of joined buttons choosing one of a few options, in the options' order; `value` is null when none applies.
export function Segmented<K extends string>({ label, options, value, onChange, disabled }: Props<K>) {
  return (
    <div class="segmented" role="radiogroup" aria-label={label}>
      {(Object.keys(options) as K[]).map((key) => {
        const option = options[key];
        return (
          <button role="radio" aria-checked={value === key} class={value === key ? "primary" : ""} disabled={disabled?.(key)} onClick={() => onChange(key)}>
            {typeof option === "string" ? option : option.label}
          </button>
        );
      })}
    </div>
  );
}
