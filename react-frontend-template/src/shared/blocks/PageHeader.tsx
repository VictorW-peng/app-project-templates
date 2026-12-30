import clsx from 'clsx';
import type { ReactNode } from 'react';
import './PageHeader.css';

export interface PageHeaderProps {
  title: string;
  description?: string;
  badge?: ReactNode;
  actions?: ReactNode;
  headingAs?: 'h1' | 'h2';
  className?: string;
}

export function PageHeader({
  title,
  description,
  badge,
  actions,
  headingAs = 'h1',
  className,
}: PageHeaderProps) {
  const Heading = headingAs;
  return (
    <header className={clsx('blk-page-header', className)}>
      <div className="blk-page-header__main">
        <div className="blk-page-header__title-row">
          <Heading className="blk-page-header__title">{title}</Heading>
          {badge}
        </div>
        {description ? <p className="blk-page-header__desc">{description}</p> : null}
      </div>
      {actions ? <div className="blk-page-header__actions">{actions}</div> : null}
    </header>
  );
}

export interface FilterBarProps {
  primary?: ReactNode;
  secondary?: ReactNode;
  standalone?: boolean;
  className?: string;
}

export function FilterBar({
  primary,
  secondary,
  standalone = false,
  className,
}: FilterBarProps) {
  return (
    <div
      className={clsx(
        'blk-filter-bar',
        standalone && 'blk-filter-bar--standalone',
        className,
      )}
    >
      <div className="blk-filter-bar__group blk-filter-bar__group--primary">{primary}</div>
      {secondary ? <div className="blk-filter-bar__group">{secondary}</div> : null}
    </div>
  );
}
