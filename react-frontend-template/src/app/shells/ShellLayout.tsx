import type { ReactNode } from 'react';
import { BrandMark } from '../../shared/components/brand-mark/BrandMark';

export function ShellLayout({
  title,
  headerTitle,
  navigation,
  headerActions,
  children,
}: {
  title?: string;
  headerTitle?: string;
  navigation?: ReactNode;
  headerActions?: ReactNode;
  children: ReactNode;
}) {
  if (!title) return <main className="shell-layout shell-layout--embed">{children}</main>;
  return (
    <div className="shell-layout">
      <header className="topbar">
        <div className="topbar__inner">
          <div className="topbar__left">
            <div className="topbar__brand">
              <BrandMark />
              <strong>{headerTitle ?? title}</strong>
            </div>
            {navigation}
          </div>
          {headerActions}
        </div>
      </header>
      <main className="main-viewport">{children}</main>
    </div>
  );
}
