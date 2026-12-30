import clsx from 'clsx';
import type { ReactNode } from 'react';
import { Link } from 'react-router';
import './Segmented.css';

export interface SegmentedOption<T extends string = string> {
  value: T;
  label: ReactNode;
  icon?: ReactNode;
  disabled?: boolean;
  to?: string;
  state?: unknown;
}

export interface SegmentedProps<T extends string = string> {
  options: SegmentedOption<T>[];
  value: T;
  onChange?: (value: T) => void;
  size?: 'sm' | 'md';
  ariaLabel?: string;
  className?: string;
}

export function Segmented<T extends string = string>({
  options,
  value,
  onChange,
  size = 'md',
  ariaLabel,
  className,
}: SegmentedProps<T>) {
  return (
    <div
      className={clsx('ui-segmented', size === 'sm' && 'ui-segmented--sm', className)}
      role="group"
      aria-label={ariaLabel}
    >
      {options.map((option) => {
        const active = option.value === value;
        const itemClass = clsx('ui-segmented__item', active && 'ui-segmented__item--active');
        if (option.to) {
          return (
            <Link
              key={option.value}
              to={option.to}
              state={option.state}
              className={itemClass}
              aria-current={active ? 'page' : undefined}
            >
              {option.icon}
              <span>{option.label}</span>
            </Link>
          );
        }
        return (
          <button
            key={option.value}
            type="button"
            disabled={option.disabled}
            aria-pressed={active}
            className={itemClass}
            onClick={() => onChange?.(option.value)}
          >
            {option.icon}
            <span>{option.label}</span>
          </button>
        );
      })}
    </div>
  );
}
