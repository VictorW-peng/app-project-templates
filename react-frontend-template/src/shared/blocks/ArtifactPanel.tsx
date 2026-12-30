import clsx from 'clsx';
import { ChevronLeft, ChevronRight, Database, Sparkles } from 'lucide-react';
import { Component, type ReactNode } from 'react';
import { Badge } from '../ui/Badge';
import { Button } from '../ui/Button';
import { StateView } from '../ui/StateView';
import './ArtifactPanel.css';

interface ArtifactBoundaryState {
  hasError: boolean;
}

class ArtifactErrorBoundary extends Component<
  { children: ReactNode; resetKey?: string | number; onRetry?: () => void },
  ArtifactBoundaryState
> {
  state: ArtifactBoundaryState = { hasError: false };

  static getDerivedStateFromError(): ArtifactBoundaryState {
    return { hasError: true };
  }

  componentDidUpdate(prevProps: { resetKey?: string | number }) {
    if (this.state.hasError && prevProps.resetKey !== this.props.resetKey) {
      this.setState({ hasError: false });
    }
  }

  componentDidCatch() {
    // 局部隔离产物渲染异常，避免影响宿主工作台。
  }

  private handleRetry = () => {
    this.props.onRetry?.();
    this.setState({ hasError: false });
  };

  render() {
    if (this.state.hasError) {
      return (
        <StateView
          kind="error"
          compact
          title="产物视图渲染异常"
          description="当前产物数据结构异常，已隔离显示以免影响主业务操作。"
          action={
            <Button size="sm" onClick={this.handleRetry}>
              尝试恢复
            </Button>
          }
        />
      );
    }
    return this.props.children;
  }
}

export interface ArtifactVersionControl {
  current: number;
  total: number;
  onChange?: (next: number) => void;
}

export interface ArtifactPanelProps {
  title: string;
  subtitle?: string;
  trustSource: 'source' | 'ai';
  trustLabel?: string;
  version?: ArtifactVersionControl;
  actions?: ReactNode;
  onRetry?: () => void;
  children: ReactNode;
  className?: string;
}

export function ArtifactPanel({
  title,
  subtitle,
  trustSource,
  trustLabel,
  version,
  actions,
  onRetry,
  children,
  className,
}: ArtifactPanelProps) {
  const isAi = trustSource === 'ai';
  const defaultTrustLabel = isAi ? '✦ AI 推演' : '确定性源数据';

  return (
    <section className={clsx('blk-artifact', isAi && 'blk-artifact--ai', className)}>
      <header className="blk-artifact__header">
        <div className="blk-artifact__title-group">
          <div className="blk-artifact__title-row">
            <h2 className="blk-artifact__title">{title}</h2>
            <Badge
              tone={isAi ? 'ai' : 'brand'}
              icon={isAi ? <Sparkles size={11} /> : <Database size={11} />}
            >
              {trustLabel ?? defaultTrustLabel}
            </Badge>
          </div>
          {subtitle ? <p className="blk-artifact__subtitle">{subtitle}</p> : null}
        </div>
        <div className="blk-artifact__toolbar">
          {version ? (
            <div className="blk-artifact__pager" aria-label="产物版本切换">
              <button
                type="button"
                className="blk-artifact__pager-btn"
                aria-label="上一版本"
                disabled={version.current <= 1}
                onClick={() => version.onChange?.(version.current - 1)}
              >
                <ChevronLeft size={14} />
              </button>
              <span className="blk-artifact__version">
                v{version.current} / v{version.total}
              </span>
              <button
                type="button"
                className="blk-artifact__pager-btn"
                aria-label="下一版本"
                disabled={version.current >= version.total}
                onClick={() => version.onChange?.(version.current + 1)}
              >
                <ChevronRight size={14} />
              </button>
            </div>
          ) : null}
          {actions}
        </div>
      </header>
      <div className="blk-artifact__body">
        <ArtifactErrorBoundary resetKey={version?.current} onRetry={onRetry}>
          {children}
        </ArtifactErrorBoundary>
      </div>
    </section>
  );
}
