import clsx from 'clsx';
import type { HTMLAttributes, ReactNode } from 'react';
import './Badge.css';

export type BadgeTone = 'neutral' | 'brand' | 'success' | 'warning' | 'danger' | 'ai';

export interface BadgeProps extends HTMLAttributes<HTMLSpanElement> {
  tone?: BadgeTone;
  size?: 'sm' | 'md';
  dot?: boolean;
  icon?: ReactNode;
}

export function Badge({
  tone = 'neutral',
  size = 'sm',
  dot = false,
  icon,
  className,
  children,
  ...rest
}: BadgeProps) {
  return (
    <span
      className={clsx(
        'ui-badge',
        tone !== 'neutral' && `ui-badge--${tone}`,
        size === 'md' && 'ui-badge--md',
        className,
      )}
      {...rest}
    >
      {dot ? <span className="ui-badge__dot" aria-hidden="true" /> : null}
      {icon ? (
        <span className="ui-badge__icon" aria-hidden="true">
          {icon}
        </span>
      ) : null}
      {children}
    </span>
  );
}
