function SelectionField({
  name,
  label,
  required = false,
  value,
  onChange,
  options = [],
  optionLabel = "Select an option",
  disabled = false,
  error,
  size = "md",
}) {
  const sizeClasses = {
    sm: {
      label: "text-xs",
      select: "text-xs p-1.5",
    },
    md: {
      label: "text-sm",
      select: "text-sm p-2.5",
    },
    lg: {
      label: "text-base",
      select: "text-base p-3",
    },
  };

  return (
    <div className="flex flex-col gap-2">
      <label
        htmlFor={name}
        className={`${sizeClasses[size].label} font-base text-cream`}
      >
        {label} {required && "*"}
      </label>

      <select
        id={name}
        name={name}
        value={value ?? ""}
        onChange={onChange}
        required={required}
        disabled={disabled}
        className={`bg-bg-primary outline-none border border-border/40 focus:border-gold/50 rounded-md ${sizeClasses[size].select} text-cream transition-colors`}
      >
        <option value="" disabled>
          {optionLabel}
        </option>

        {options.map((option) => {
          const optionValue =
            typeof option === "string" ? option : option.value;
          const optionText = typeof option === "string" ? option : option.label;

          return (
            <option key={optionValue} value={optionValue}>
              {optionText}
            </option>
          );
        })}
      </select>

      {error && <p className="text-xs text-red-400">{error}</p>}
    </div>
  );
}

export default SelectionField;
