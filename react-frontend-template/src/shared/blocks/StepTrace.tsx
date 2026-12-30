import clsx from 'clsx';
import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  EyeOff,
  Loader2,
  Scissors,
  Sparkles,
} from 'lucide-react';
import { useState } from 'react';
import { Badge, type BadgeTone } from '../ui/Badge';
import './StepTrace.css';

export type StepTraceStatus = 'running' | 'available' | 'truncated' | 'hidden' | 'error';

export interface StepTraceItem {
  id: string;
  label: string;
  status: StepTraceStatus;
  durationMs?: number;
  detail?: string;
}

export interface StepTraceProps {
  title?: string;
  summary?: string;
  steps: StepTraceItem[];
  defaultExpanded?: boolean;
  className?: string;
}

const statusMeta: Record<StepTraceStatus, { label: string; tone: BadgeTone }> = {
  running: { label: '执行中', tone: 'ai' },
  available: { label: '已获取', tone: 'success' },
  truncated: { label: '已截断', tone: 'warning' },
  hidden: { label: '已脱敏隐藏', tone: 'neutral' },
  error: { label: '失败', tone: 'danger' },
};

function statusIcon(status: StepTraceStatus) {
  switch (status) {
    case 'running':
      return <Loader2 size={13} className="ui-btn__spinner" />;
    case 'available':
      return <CheckCircle2 size={13} />;
    case 'truncated':
      return <Scissors size={13} />;
    case 'hidden':
      return <EyeOff size={13} />;
    case 'error':
      return <AlertTriangle size={13} />;
  }
}

export function StepTrace({
  title = '推理与工具调用轨迹',
  summary,
  steps,
  defaultExpanded = false,
  className,
}: StepTraceProps) {
  const [expanded, setExpanded] = useState(defaultExpanded);
  const totalMs = steps.reduce((sum, item) => sum + (item.durationMs ?? 0), 0);

  return (
    <div className={clsx('blk-trace', className)}>
      <button
        type="button"
        className="blk-trace__toggle"
        aria-expanded={expanded}
        onClick={() => setExpanded((prev) => !prev)}
      >
        <span className="blk-trace__toggle-left">
          {expanded ? <ChevronDown size={15} /> : <ChevronRight size={15} />}
          <Sparkles size={14} aria-hidden="true" />
          <span>{title}</span>
        </span>
        <span className="blk-trace__summary">
          {summary ?? `${steps.length} 步 · ${(totalMs / 1000).toFixed(1)}s`}
        </span>
      </button>
      {expanded ? (
        <ol className="blk-trace__list">
          {steps.map((step) => {
            const meta = statusMeta[step.status];
            return (
              <li key={step.id} className="blk-trace__item">
                <div className="blk-trace__row">
                  <span className="blk-trace__label">
                    {statusIcon(step.status)}
                    <span>{step.label}</span>
                  </span>
                  <span className="blk-trace__meta">
                    {step.durationMs !== undefined ? (
                      <span className="blk-trace__duration">{step.durationMs}ms</span>
                    ) : null}
                    <Badge tone={meta.tone}>{meta.label}</Badge>
                  </span>
                </div>
                {step.status === 'hidden' ? (
                  <p className="blk-trace__detail">受权限或脱敏策略限制，该步骤输出已隐藏。</p>
                ) : step.detail ? (
                  <p className="blk-trace__detail">{step.detail}</p>
                ) : null}
              </li>
            );
          })}
        </ol>
      ) : null}
    </div>
  );
}
