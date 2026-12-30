import { Select } from 'antd';
import { Database, RotateCcw, Sparkles } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import {
  ComposerBox,
  FilterBar,
  InlineConfirmCard,
  SplitWorkspace,
  StepTrace,
  type ComposerContextChip,
  type InlineConfirmStatus,
  type StepTraceItem,
} from '../../../shared/blocks';
import { Badge, Button, Card, SearchInput, StatCard } from '../../../shared/ui';

interface BatchRow {
  id: string;
  line: string;
  stage: string;
  yieldRate: string;
  status: 'normal' | 'warning' | 'risk';
  updatedAt: string;
}

interface ConfirmRecord {
  status: InlineConfirmStatus;
  remainingSeconds: number;
  frozenTarget: string;
}

const DEFAULT_CONFIRM_SECONDS = 45;

const initialBatches: BatchRow[] = [
  {
    id: 'LOT-2026-0418',
    line: 'FAB-02 蚀刻线',
    stage: '腔室干法刻蚀',
    yieldRate: '94.2%',
    status: 'risk',
    updatedAt: '10:42:15',
  },
  {
    id: 'LOT-2026-0419',
    line: 'FAB-01 光刻线',
    stage: '显影复检',
    yieldRate: '99.1%',
    status: 'normal',
    updatedAt: '10:39:08',
  },
  {
    id: 'LOT-2026-0420',
    line: 'FAB-02 蚀刻线',
    stage: '粒子在线监控',
    yieldRate: '97.4%',
    status: 'warning',
    updatedAt: '10:35:50',
  },
  {
    id: 'LOT-2026-0421',
    line: 'FAB-03 薄膜线',
    stage: 'CVD 沉积',
    yieldRate: '99.4%',
    status: 'normal',
    updatedAt: '10:28:11',
  },
];

const sampleSteps: StepTraceItem[] = [
  {
    id: 'step-1',
    label: '查询 MES 批次良率与腔室传感时序',
    status: 'available',
    durationMs: 240,
    detail: '读取过去 6 小时 36 条实时传感器记录，确认 CH-04 射频反射功率漂移 +8.6%。',
  },
  {
    id: 'step-2',
    label: '检索历史同类根因工单（Top 50）',
    status: 'truncated',
    durationMs: 410,
    detail: '原始匹配 148 条工单，已按相关度截断展示前 12 条摘要。',
  },
  {
    id: 'step-3',
    label: '校验设备维护台账与值班审批人',
    status: 'hidden',
    durationMs: 120,
    detail: 'internal-contact-phone-must-stay-hidden',
  },
];

function createConfirmRecord(batch: BatchRow): ConfirmRecord {
  return {
    status: 'pending',
    remainingSeconds: DEFAULT_CONFIRM_SECONDS,
    frozenTarget: `${batch.id} · ${batch.line}`,
  };
}

export function WorkbenchView() {
  const [keyword, setKeyword] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [selectedId, setSelectedId] = useState<string>(initialBatches[0].id);
  const [asideCollapsed, setAsideCollapsed] = useState(false);
  const [prompt, setPrompt] = useState('');
  const [confirmByBatch, setConfirmByBatch] = useState<Record<string, ConfirmRecord>>(() =>
    Object.fromEntries(initialBatches.map((batch) => [batch.id, createConfirmRecord(batch)])),
  );
  const [reply, setReply] = useState(
    '已结合 LOT-2026-0418 腔室传感数据与历史根因案例，建议暂停 CH-04 自动上片并创建校准复核单。',
  );

  const filtered = useMemo(
    () =>
      initialBatches.filter((row) => {
        const matchStatus = statusFilter === 'all' || row.status === statusFilter;
        const q = keyword.trim().toLowerCase();
        const matchText =
          !q ||
          row.id.toLowerCase().includes(q) ||
          row.line.toLowerCase().includes(q) ||
          row.stage.toLowerCase().includes(q);
        return matchStatus && matchText;
      }),
    [keyword, statusFilter],
  );

  const selected = initialBatches.find((item) => item.id === selectedId);
  const activeBatchKey = selected ? selected.id : initialBatches[0].id;
  const activeConfirm =
    confirmByBatch[activeBatchKey] ?? createConfirmRecord(selected ?? initialBatches[0]);

  useEffect(() => {
    if (activeConfirm.status !== 'pending' || activeConfirm.remainingSeconds <= 0) {
      return;
    }
    const timer = window.setInterval(() => {
      setConfirmByBatch((prev) => {
        const current = prev[activeBatchKey];
        if (!current || current.status !== 'pending' || current.remainingSeconds <= 0) {
          return prev;
        }
        const nextSeconds = current.remainingSeconds - 1;
        return {
          ...prev,
          [activeBatchKey]: {
            ...current,
            remainingSeconds: nextSeconds,
            status: nextSeconds <= 0 ? 'expired' : 'pending',
          },
        };
      });
    }, 1000);
    return () => window.clearInterval(timer);
  }, [activeBatchKey, activeConfirm.status, activeConfirm.remainingSeconds]);

  const chips: ComposerContextChip[] = selected
    ? [{ id: selected.id, kind: '批次', label: `${selected.id} (${selected.yieldRate})` }]
    : [];

  function updateActiveConfirm(nextStatus: InlineConfirmStatus) {
    setConfirmByBatch((prev) => {
      const base = prev[activeBatchKey] ?? createConfirmRecord(selected ?? initialBatches[0]);
      return {
        ...prev,
        [activeBatchKey]: {
          ...base,
          status: nextStatus,
          remainingSeconds:
            nextStatus === 'pending' ? DEFAULT_CONFIRM_SECONDS : base.remainingSeconds,
        },
      };
    });
  }

  function handleSend() {
    const text = prompt.trim();
    if (!text) return;
    setReply(
      `针对「${selected ? selected.id : '当前筛选视图'}」收到指令“${text}”：已重新核对腔室曲线，良率波动集中在边缘晶圆区域，建议维持隔离并执行校准确认。`,
    );
    setPrompt('');
  }

  return (
    <div className="ds-showcase-stack">
      <div className="ds-stat-grid">
        <StatCard
          label="在制受控批次"
          value={128}
          unit="批"
          delta="实时同步"
          deltaTone="brand"
          badge={<Badge icon={<Database size={11} />}>源系统</Badge>}
        />
        <StatCard
          label="平均综合良率"
          value="98.64%"
          delta="+0.32%"
          deltaTone="success"
          hint="近 24 小时"
        />
        <StatCard
          label="待核验告警"
          value={3}
          unit="项"
          delta="1 项高优"
          deltaTone="warning"
          hint="FAB-02 集中"
        />
        <StatCard
          surface="ai"
          label="预计良率漂移风险"
          value="2.8%"
          delta="高置信度"
          deltaTone="ai"
          hint="未来 4 小时预测"
          badge={
            <Badge tone="ai" icon={<Sparkles size={11} />}>
              ✦ AI 推演
            </Badge>
          }
        />
      </div>

      <SplitWorkspace
        asideCollapsed={asideCollapsed}
        onToggleAside={() => setAsideCollapsed((prev) => !prev)}
        asideLabel="业务副驾"
        main={
          <Card
            padding="none"
            title="产线批次监控台账"
            subtitle="点击任意批次行，右侧副驾输入舱将同步绑定对象胶囊并隔离各批次确认快照"
            extra={<Badge tone="brand">确定性源数据</Badge>}
          >
            <FilterBar
              primary={
                <>
                  <SearchInput
                    value={keyword}
                    onChange={setKeyword}
                    placeholder="搜索批次号、产线或工序…"
                    wrapperClassName="ds-search"
                  />
                  <Select
                    aria-label="按风险状态筛选"
                    className="ds-select"
                    value={statusFilter}
                    onChange={setStatusFilter}
                    options={[
                      { value: 'all', label: '全部状态' },
                      { value: 'risk', label: '高风险' },
                      { value: 'warning', label: '波动关注' },
                      { value: 'normal', label: '受控正常' },
                    ]}
                  />
                </>
              }
              secondary={
                <Button
                  variant="secondary"
                  onClick={() => {
                    setKeyword('');
                    setStatusFilter('all');
                  }}
                >
                  重置筛选
                </Button>
              }
            />
            <div className="table-scroll">
              <table className="data-table" aria-label="产线批次监控表">
                <thead>
                  <tr>
                    <th>批次编号</th>
                    <th>产线</th>
                    <th>当前工序</th>
                    <th>实时良率</th>
                    <th>状态</th>
                    <th>更新时间</th>
                  </tr>
                </thead>
                <tbody>
                  {filtered.map((row) => (
                    <tr
                      key={row.id}
                      className={
                        row.id === selectedId
                          ? 'ds-row--selected ds-row-clickable'
                          : 'ds-row-clickable'
                      }
                      onClick={() => setSelectedId(row.id)}
                    >
                      <td className="cell-id">
                        <Button size="sm" variant="ghost" aria-pressed={row.id === selectedId}>
                          {row.id}
                        </Button>
                      </td>
                      <td className="cell-title">{row.line}</td>
                      <td>{row.stage}</td>
                      <td className="tabular-num">{row.yieldRate}</td>
                      <td>
                        <Badge
                          dot
                          tone={
                            row.status === 'risk'
                              ? 'danger'
                              : row.status === 'warning'
                                ? 'warning'
                                : 'success'
                          }
                        >
                          {row.status === 'risk'
                            ? '高风险'
                            : row.status === 'warning'
                              ? '波动关注'
                              : '受控正常'}
                        </Badge>
                      </td>
                      <td className="tabular-num cell-desc">{row.updatedAt}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="table-footer">
              <span>共 {filtered.length} 条批次记录</span>
              <span>当前绑定：{selected ? selected.id : '未选择'}</span>
            </div>
          </Card>
        }
        aside={
          <Card
            title="产线排障副驾"
            subtitle="LUI + GUI 对象双向协同"
            extra={
              <Badge tone="ai" icon={<Sparkles size={11} />}>
                ✦ AI 推演
              </Badge>
            }
          >
            <div className="ds-copilot-stack">
              <StepTrace steps={sampleSteps} defaultExpanded />
              <div className="ds-message ds-message--ai">
                <div className="ds-message__head">
                  <Badge tone="ai" icon={<Sparkles size={11} />}>
                    ✦ AI 推演结论
                  </Badge>
                  <span>基于 3 项工具核验</span>
                </div>
                <p className="ds-message__body">{reply}</p>
              </div>
              <InlineConfirmCard
                actionName="暂停 CH-04 自动上片并创建校准单"
                target={activeConfirm.frozenTarget}
                params={[
                  { label: '执行动作', value: 'HOLD_CHAMBER' },
                  { label: '优先级', value: 'P1 · 紧急复核' },
                  { label: '影响晶圆', value: '25 片（在制）' },
                ]}
                impact="批准后仅暂停后续上片，不会中断当前在刻晶圆；拒绝将保持监控观察。"
                status={activeConfirm.status}
                remainingSeconds={activeConfirm.remainingSeconds}
                decisionNote={
                  activeConfirm.status === 'approved'
                    ? `已批准（${activeConfirm.frozenTarget}）：系统已登记校准工单 CAL-2026-091，操作已收敛为只读回执。`
                    : activeConfirm.status === 'rejected'
                      ? `已拒绝（${activeConfirm.frozenTarget}）：保持当前排产计划不变，继续监控传感器波动。`
                      : undefined
                }
                onApprove={() => updateActiveConfirm('approved')}
                onReject={() => updateActiveConfirm('rejected')}
              />
              {activeConfirm.status !== 'pending' ? (
                <Button
                  size="sm"
                  variant="ghost"
                  icon={<RotateCcw size={13} />}
                  onClick={() => updateActiveConfirm('pending')}
                >
                  重置当前批次确认卡演示态
                </Button>
              ) : null}
              <ComposerBox
                value={prompt}
                onChange={setPrompt}
                onSend={handleSend}
                contexts={chips}
                onRemoveContext={() => setSelectedId('')}
                outputFormat="诊断建议"
                placeholder="向副驾追问选中批次的根因或建议动作…"
              />
            </div>
          </Card>
        }
      />
    </div>
  );
}
