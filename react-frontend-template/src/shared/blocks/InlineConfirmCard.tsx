import clsx from 'clsx';
import { Check, Clock, ShieldCheck, X } from 'lucide-react';
import { Badge, type BadgeTone } from '../ui/Badge';
import { Button } from '../ui/Button';
import './InlineConfirmCard.css';

export type InlineConfirmStatus = 'pending' | 'approved' | 'rejected' | 'expired';

export interface InlineConfirmParam {
  label: string;
  value: string;
}

export interface InlineConfirmCardProps {
  actionName: string;
  target: string;
  params: InlineConfirmParam[];
  impact: string;
  status: InlineConfirmStatus;
  remainingSeconds?: number;
  decisionNote?: string;
  loading?: boolean;
  onApprove?: () => void;
  onReject?: () => void;
  className?: string;
}

const statusBadge: Record<InlineConfirmStatus, { label: string; tone: BadgeTone }> = {
  pending: { label: '待人工确认', tone: 'ai' },
  approved: { label: '已批准执行', tone: 'success' },
  rejected: { label: '已拒绝', tone: 'neutral' },
  expired: { label: '已超时失效', tone: 'warning' },
};

export function InlineConfirmCard({
  actionName,
  target,
  params,
  impact,
  status,
  remainingSeconds,
  decisionNote,
  loading = false,
  onApprove,
  onReject,
  className,
}: InlineConfirmCardProps) {
  const timedOut =
    status === 'pending' && remainingSeconds !== undefined && remainingSeconds <= 0;
  const effectiveStatus: InlineConfirmStatus = timedOut ? 'expired' : status;
  const badge = statusBadge[effectiveStatus];
  const isActionable = effectiveStatus === 'pending';
  const showFooter = status === 'pending' || effectiveStatus === 'expired';

  return (
    <section
      className={clsx('blk-confirm', !isActionable && 'blk-confirm--resolved', className)}
      aria-label={`写操作确认：${actionName}`}
    >
      <div className="blk-confirm__header">
        <div className="blk-confirm__heading">
          <h3 className="blk-confirm__title">
            <ShieldCheck size={16} aria-hidden="true" />
            <span>{actionName}</span>
          </h3>
          <span className="blk-confirm__target">目标对象：{target}</span>
        </div>
        <Badge tone={badge.tone}>{badge.label}</Badge>
      </div>

      <dl className="blk-confirm__params">
        {params.map((item) => (
          <div key={item.label} className="blk-confirm__param">
            <dt>{item.label}</dt>
            <dd>{item.value}</dd>
          </div>
        ))}
      </dl>

      <p className="blk-confirm__impact">
        {effectiveStatus === 'expired'
          ? (decisionNote ?? '确认窗口已超时失效，如需执行请重新发起写操作建议。')
          : (decisionNote ?? impact)}
      </p>

      {showFooter ? (
        <div className="blk-confirm__footer">
          {remainingSeconds !== undefined ? (
            <span className="blk-confirm__timer">
              <Clock size={13} aria-hidden="true" />
              {timedOut || effectiveStatus === 'expired'
                ? '确认已超时失效'
                : `剩余 ${remainingSeconds}s 自动失效`}
            </span>
          ) : null}
          <div className="blk-confirm__actions">
            <Button
              size="sm"
              variant="secondary"
              disabled={loading || !isActionable}
              icon={<X size={13} />}
              onClick={() => {
                if (isActionable) onReject?.();
              }}
            >
              拒绝
            </Button>
            <Button
              size="sm"
              variant="primary"
              loading={loading && isActionable}
              disabled={!isActionable}
              icon={<Check size={13} />}
              onClick={() => {
                if (isActionable) onApprove?.();
              }}
            >
              批准执行
            </Button>
          </div>
        </div>
      ) : null}
    </section>
  );
}
