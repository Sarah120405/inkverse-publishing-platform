function InputFiled({
  label,
  name,
  type,
  value,
  placeholder,
  onChange,
  required = false,
  maxLength,
  error,
  disabled = false,
  size = "md",
  onKeyDown = null,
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
      <div className="flex justify-between items-center">
        <label
          htmlFor={name}
          className={` ${sizeClasses[size].label} font-base text-cream`}
        >
          {label} {required && "*"}
        </label>
        {maxLength && (
          <span className="text-[10px] text-cream-dim/50">
            {String(value ?? "").length}/{maxLength}
          </span>
        )}
      </div>
      <input
        type={type}
        id={name}
        name={name}
        placeholder={placeholder}
        value={value ?? ""}
        onChange={onChange}
        required={required}
        maxLength={maxLength}
        disabled={disabled}
        onKeyDown={onKeyDown}
        className={`bg-transparent outline-none border border-border/40 focus:border-gold/50 rounded-md text-cream ${sizeClasses[size].select}  transition-colors`}
      />
    </div>
  );
}

export default InputFiled;
