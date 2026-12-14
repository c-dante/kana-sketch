type Props<T extends string> = {
  options: readonly T[];
  labels: Record<T, string>;
  value: T;
  onChange: (value: T) => void;
  label: string;
};

// A row of tabs, one per option.
export function Tabs<T extends string>({ options, labels, value, onChange, label }: Props<T>) {
  return (
    <div class="tabs" role="tablist" aria-label={label}>
      {options.map((option) => (
        <button role="tab" class="tab" aria-selected={option === value} onClick={() => onChange(option)}>
          {labels[option]}
        </button>
      ))}
    </div>
  );
}
