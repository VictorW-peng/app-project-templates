import clsx from 'clsx';
import { PanelRightClose, PanelRightOpen } from 'lucide-react';
import type { ReactNode } from 'react';
import { Button } from '../ui/Button';
import './SplitWorkspace.css';

export interface SplitWorkspaceProps {
  main: ReactNode;
  aside: ReactNode;
  ratio?: 'wide-main' | 'balanced' | 'wide-aside';
  asideCollapsed?: boolean;
  onToggleAside?: () => void;
  asideLabel?: string;
  className?: string;
}

export function SplitWorkspace({
  main,
  aside,
  ratio = 'wide-main',
  asideCollapsed = false,
  onToggleAside,
  asideLabel = '副驾面板',
  className,
}: SplitWorkspaceProps) {
  return (
    <div className={className}>
      {onToggleAside ? (
        <div className="blk-split__collapse-bar">
          <Button
            size="sm"
            variant="secondary"
            icon={asideCollapsed ? <PanelRightOpen size={14} /> : <PanelRightClose size={14} />}
            onClick={onToggleAside}
            aria-expanded={!asideCollapsed}
          >
            {asideCollapsed ? `展开${asideLabel}` : `收起${asideLabel}`}
          </Button>
        </div>
      ) : null}
      <div
        className={clsx(
          'blk-split',
          ratio === 'balanced' && 'blk-split--balanced',
          ratio === 'wide-aside' && 'blk-split--wide-aside',
          asideCollapsed && 'blk-split--collapsed',
        )}
      >
        <div className="blk-split__main">{main}</div>
        {!asideCollapsed ? <aside className="blk-split__aside">{aside}</aside> : null}
      </div>
    </div>
  );
}
