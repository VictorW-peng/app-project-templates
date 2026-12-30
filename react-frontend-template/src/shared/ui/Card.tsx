import clsx from 'clsx';
import type { HTMLAttributes, ReactNode } from 'react';
import { Badge, type BadgeTone } from './Badge';
import './Card.css';

export interface CardProps extends Omit<HTMLAttributes<HTMLDivElement>, 'title'> {
  surface?: 'default' | 'subtle' | 'ai';
  padding?: 'none' | 'sm' | 'md';
  title?: ReactNode;
  subtitle?: ReactNode;
  extra?: ReactNode;
  footer?: ReactNode;
  interactive?: boolean;
}

export function Card({
  surface = 'default',
  padding = 'md',
  title,
  subtitle,
  extra,
  footer,
  interactive = false,
  className,
  children,
  ...rest
}: CardProps) {
  const hasHeader = Boolean(title || subtitle || extra);
  return (
    <div
      className={clsx(
        'ui-card',
        surface !== 'default' && `ui-card--${surface}`,
        interactive && 'ui-card--interactive',
        className,
      )}
      {...rest}
    >
      {hasHeader ? (
        <div className="ui-card__header">
          <div className="ui-card__titles">
            {title ? <h2 className="ui-card__title">{title}</h2> : null}
            {subtitle ? <p className="ui-card__subtitle">{subtitle}</p> : null}
          </div>
          {extra ? <div className="ui-card__extra">{extra}</div> : null}
        </div>
      ) : null}
      <div
        className={clsx(
          'ui-card__body',
          padding === 'sm' && 'ui-card__body--sm',
          padding === 'none' && 'ui-card__body--none',
        )}
      >
        {children}
      </div>
      {footer ? <div className="ui-card__footer">{footer}</div> : null}
    </div>
  );
}

export interface StatCardProps {
  label: string;
  value: string | number;
  unit?: string;
  delta?: string;
  deltaTone?: BadgeTone;
  hint?: string;
  badge?: ReactNode;
  surface?: 'default' | 'ai';
  className?: string;
}

export function StatCard({
  label,
  value,
  unit,
  delta,
  deltaTone = 'neutral',
  hint,
  badge,
  surface = 'default',
  className,
}: StatCardProps) {
  return (
    <Card surface={surface} padding="sm" className={className}>
      <div className="ui-stat">
        <div className="ui-stat__top">
          <span className="ui-stat__label">{label}</span>
          {badge}
        </div>
        <div className="ui-stat__metric">
          <span className="ui-stat__value">{value}</span>
          {unit ? <span className="ui-stat__unit">{unit}</span> : null}
        </div>
        {delta || hint ? (
          <div className="ui-stat__foot">
            {delta ? <Badge tone={deltaTone}>{delta}</Badge> : <span />}
            {hint ? <span>{hint}</span> : null}
          </div>
        ) : null}
      </div>
    </Card>
  );
}
