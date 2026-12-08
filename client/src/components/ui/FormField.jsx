import { forwardRef, useId } from 'react';

// Label + control + inline error, wired together for screen readers.
const FormField = forwardRef(function FormField({ label, error, hint, as = 'input', children, className = '', inputClassName = '', endAdornment, ...props }, ref) {
  const id = useId();
  const Tag = as;
  const control = (
    <Tag
      id={id}
      ref={ref}
      aria-invalid={!!error}
      aria-describedby={error ? `${id}-err` : hint ? `${id}-hint` : undefined}
      className={`field ${error ? 'field-error' : ''} ${inputClassName} ${endAdornment ? 'pr-11' : ''}`}
      {...props}
    >
      {children}
    </Tag>
  );
  return (
    <div className={className}>
      <label htmlFor={id} className="label">{label}{props.required && <span className="text-bad" aria-hidden="true"> *</span>}</label>
      {endAdornment ? (
        <div className="relative">
          {control}
          <div className="absolute inset-y-0 right-0 flex items-center pr-2">{endAdornment}</div>
        </div>
      ) : control}
      {hint && !error && <p id={`${id}-hint`} className="mt-1 text-xs text-slate-500">{hint}</p>}
      {error && <p id={`${id}-err`} className="mt-1 text-xs font-medium text-bad">{error}</p>}
    </div>
  );
});
export default FormField;
