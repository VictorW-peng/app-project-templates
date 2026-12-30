import clsx from 'clsx';
import { AlertCircle, Inbox, Loader2, ShieldAlert } from 'lucide-react';
import type { ReactNode } from 'react';
import './StateView.css';

export type StateViewKind = 'loading' | 'empty' | 'error' | 'forbidden';

export interface StateViewProps {
  kind: StateViewKind;
  title: string;
  description?: string;
  icon?: ReactNode;
  action?: ReactNode;
  headingAs?: 'h1' | 'h2' | 'p';
  compact?: boolean;
  className?: string;
}

function defaultIcon(kind: StateViewKind): ReactNode {
  switch (kind) {
    case 'loading':
      return <Loader2 size={20} className="ui-state__spinner" />;
    case 'error':
      return <AlertCircle size={20} />;
    case 'forbidden':
      return <ShieldAlert size={20} />;
    default:
      return <Inbox size={20} />;
  }
}

export function StateView({
  kind,
  title,
  description,
  icon,
  action,
  headingAs = 'h2',
  compact = false,
  className,
}: StateViewProps) {
  const Heading = headingAs;
  const role = kind === 'error' || kind === 'forbidden' ? 'alert' : kind === 'loading' ? 'status' : undefined;

  return (
    <div
      className={clsx('ui-state', `ui-state--${kind}`, compact && 'ui-state--compact', className)}
      role={role}
      aria-busy={kind === 'loading' ? true : undefined}
    >
      <span className="ui-state__icon" aria-hidden="true">
        {icon ?? defaultIcon(kind)}
      </span>
      <Heading className="ui-state__title">{title}</Heading>
      {description ? <p className="ui-state__desc">{description}</p> : null}
      {action ? <div className="ui-state__actions">{action}</div> : null}
    </div>
  );
}
