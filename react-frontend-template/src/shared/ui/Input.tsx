import clsx from 'clsx';
import { Search, X } from 'lucide-react';
import { useId, type InputHTMLAttributes, type ReactNode } from 'react';
import './Input.css';

export interface InputProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'size' | 'prefix'> {
  size?: 'sm' | 'md';
  prefix?: ReactNode;
  suffix?: ReactNode;
  invalid?: boolean;
  errorMessage?: string;
  wrapperClassName?: string;
}

export function Input({
  size = 'md',
  prefix,
  suffix,
  invalid = false,
  errorMessage,
  disabled,
  className,
  wrapperClassName,
  'aria-describedby': describedBy,
  ...rest
}: InputProps) {
  const errorId = useId();
  const hasError = invalid || Boolean(errorMessage);
  const resolvedDescribedBy = [describedBy, errorMessage ? errorId : undefined]
    .filter(Boolean)
    .join(' ');

  return (
    <div className={clsx('ui-input-field', wrapperClassName)}>
      <div
        className={clsx(
          'ui-input-wrap',
          size === 'sm' && 'ui-input-wrap--sm',
          hasError && 'ui-input-wrap--invalid',
          disabled && 'ui-input-wrap--disabled',
        )}
      >
        {prefix ? (
          <span className="ui-input__affix" aria-hidden="true">
            {prefix}
          </span>
        ) : null}
        <input
          disabled={disabled}
          aria-invalid={hasError || undefined}
          aria-describedby={resolvedDescribedBy || undefined}
          className={clsx('ui-input', className)}
          {...rest}
        />
        {suffix ? <span className="ui-input__affix">{suffix}</span> : null}
      </div>
      {errorMessage ? (
        <p id={errorId} className="ui-input__error" role="alert">
          {errorMessage}
        </p>
      ) : null}
    </div>
  );
}

export interface SearchInputProps extends Omit<InputProps, 'prefix' | 'suffix' | 'value' | 'onChange'> {
  value: string;
  onChange: (value: string) => void;
  onClear?: () => void;
}

export function SearchInput({
  value,
  onChange,
  onClear,
  placeholder = '搜索…',
  disabled,
  ...rest
}: SearchInputProps) {
  return (
    <Input
      type="search"
      value={value}
      disabled={disabled}
      placeholder={placeholder}
      prefix={<Search size={15} />}
      suffix={
        value && !disabled ? (
          <button
            type="button"
            className="ui-input__clear"
            aria-label="清空搜索"
            onClick={() => {
              onChange('');
              onClear?.();
            }}
          >
            <X size={13} />
          </button>
        ) : undefined
      }
      onChange={(event) => onChange(event.target.value)}
      {...rest}
    />
  );
}
