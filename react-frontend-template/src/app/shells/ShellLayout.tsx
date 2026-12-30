import clsx from 'clsx';
import type { ReactNode } from 'react';
import { BrandMark } from '../../shared/components/brand-mark/BrandMark';
import './shell.css';

export function ShellLayout({
  title,
  headerTitle,
  navigation,
  headerActions,
  layout = 'contained',
  children,
}: {
  title?: string;
  headerTitle?: string;
  navigation?: ReactNode;
  headerActions?: ReactNode;
  layout?: 'contained' | 'fluid';
  children: ReactNode;
}) {
  if (!title) return <main className="shell-layout shell-layout--embed">{children}</main>;
  const fluid = layout === 'fluid';
  return (
    <div className="shell-layout">
      <header className="topbar">
        <div className={clsx('topbar__inner', fluid && 'topbar__inner--fluid')}>
          <div className="topbar__left">
            <div className="topbar__brand">
              <BrandMark />
              <strong>{headerTitle ?? title}</strong>
            </div>
            {navigation}
          </div>
          <div className="topbar__actions">{headerActions}</div>
        </div>
      </header>
      <main className={clsx('main-viewport', fluid && 'main-viewport--fluid')}>{children}</main>
    </div>
  );
}
