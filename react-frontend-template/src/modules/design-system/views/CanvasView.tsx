import { Bug, Database, Sparkles } from 'lucide-react';
import { useState } from 'react';
import { ArtifactPanel, ComposerBox, SplitWorkspace } from '../../../shared/blocks';
import { Badge, Button, Card, StatCard } from '../../../shared/ui';

interface ChatTurn {
  id: string;
  role: 'user' | 'ai';
  content: string;
}

const initialTurns: ChatTurn[] = [
  {
    id: 't1',
    role: 'user',
    content: '对比 FAB-02 与 FAB-01 本周良率走势，并标出哪些是源系统实测、哪些是 AI 预测。',
  },
  {
    id: 't2',
    role: 'ai',
    content:
      '已在右侧产物舞台生成双版本对照报告：v1 展示 MES 确定性实测快照，v2 叠加未来 3 天良率漂移推演与校准建议。',
  },
];

const quickPrompts = [
  '切换到 v1 核对源数据口径',
  '补充边缘晶圆缺陷率对比',
  '导出给工艺评审会的 3 条结论',
];

function CrashProbe({ broken }: { broken: boolean }) {
  if (broken) throw new Error('Simulated artifact payload error');
  return null;
}

export function CanvasView() {
  const [turns, setTurns] = useState<ChatTurn[]>(initialTurns);
  const [input, setInput] = useState('');
  const [version, setVersion] = useState(2);
  const [simulateCrash, setSimulateCrash] = useState(false);

  function sendText(text: string) {
    const trimmed = text.trim();
    if (!trimmed) return;
    if (trimmed.includes('v1')) setVersion(1);
    setTurns((prev) => [
      ...prev,
      { id: `u-${prev.length}`, role: 'user', content: trimmed },
      {
        id: `a-${prev.length}`,
        role: 'ai',
        content: `已响应“${trimmed}”：右侧舞台已同步保持源数据与 ✦ AI 推演分层标识，可点击顶部版本切换核对 v1/v2。`,
      },
    ]);
    setInput('');
  }

  return (
    <SplitWorkspace
      ratio="balanced"
      main={
        <Card
          title="对话驱动分析流"
          subtitle="左侧自然语言意图收敛，右侧结构化产物持续演进"
          extra={<Badge tone="ai">LUI + Artifact</Badge>}
        >
          <div className="ds-chat-stream">
            {turns.map((turn) => (
              <div
                key={turn.id}
                className={
                  turn.role === 'ai' ? 'ds-message ds-message--ai' : 'ds-message ds-message--user'
                }
              >
                <div className="ds-message__head">
                  {turn.role === 'ai' ? (
                    <Badge tone="ai" icon={<Sparkles size={11} />}>
                      ✦ AI 助手
                    </Badge>
                  ) : (
                    <Badge tone="neutral">工艺工程师</Badge>
                  )}
                  <span>{turn.role === 'ai' ? '已关联右侧产物' : '需求输入'}</span>
                </div>
                <p className="ds-message__body">{turn.content}</p>
              </div>
            ))}
            <div className="ds-followups" aria-label="快捷追问">
              {quickPrompts.map((item) => (
                <Button key={item} size="sm" variant="ai" onClick={() => sendText(item)}>
                  {item}
                </Button>
              ))}
            </div>
            <ComposerBox
              value={input}
              onChange={setInput}
              onSend={() => sendText(input)}
              outputFormat="结构化报告"
              placeholder="继续追问或要求修订右侧产物舞台内容…"
            />
          </div>
        </Card>
      }
      aside={
        <ArtifactPanel
          title={version === 1 ? 'MES 本周良率核验快照' : '良率漂移根因对比与 72h 推演'}
          subtitle={
            version === 1
              ? '数据口径：MES 实时汇总表（无模型外推）'
              : '包含实测基线与 ✦ AI 推演外推区间，支持版本回溯'
          }
          trustSource={version === 1 ? 'source' : 'ai'}
          onRetry={() => setSimulateCrash(false)}
          version={{
            current: version,
            total: 2,
            onChange: (next) => {
              setSimulateCrash(false);
              setVersion(next);
            },
          }}
          actions={
            <Button
              size="sm"
              variant="ghost"
              icon={<Bug size={13} />}
              onClick={() => setSimulateCrash(true)}
            >
              模拟异常隔离
            </Button>
          }
        >
          <CrashProbe broken={simulateCrash} />
          <div className="ds-compare-grid">
            <StatCard
              label="FAB-01 实测均值"
              value="99.18%"
              delta="达标"
              deltaTone="success"
              badge={<Badge icon={<Database size={11} />}>源数据</Badge>}
            />
            <StatCard
              label="FAB-02 实测均值"
              value="96.84%"
              delta="-2.34%"
              deltaTone="warning"
              badge={<Badge icon={<Database size={11} />}>源数据</Badge>}
            />
            <StatCard
              surface={version === 2 ? 'ai' : 'default'}
              label={version === 2 ? '校准后预计回升' : '样本批次总数'}
              value={version === 2 ? '98.90%' : '64'}
              delta={version === 2 ? '+2.06% 推演' : '全量覆盖'}
              deltaTone={version === 2 ? 'ai' : 'brand'}
            />
          </div>
          <div className="ds-chart-card">
            <svg
              className="ds-chart-svg"
              viewBox="0 0 420 140"
              role="img"
              aria-label="良率实测与 AI 推演趋势折线图"
            >
              <line x1="16" y1="30" x2="404" y2="30" className="ds-chart-grid" />
              <line x1="16" y1="75" x2="404" y2="75" className="ds-chart-grid" />
              <line x1="16" y1="120" x2="404" y2="120" className="ds-chart-grid" />
              <polyline
                points="24,42 96,46 168,54 240,86"
                className="ds-chart-line--source"
              />
              {version === 2 ? (
                <polyline
                  points="240,86 312,62 392,40"
                  className="ds-chart-line--ai"
                />
              ) : null}
              <circle cx="24" cy="42" r="4" className="ds-chart-point--source" />
              <circle cx="96" cy="46" r="4" className="ds-chart-point--source" />
              <circle cx="168" cy="54" r="4" className="ds-chart-point--source" />
              <circle cx="240" cy="86" r="4" className="ds-chart-point--source" />
              {version === 2 ? (
                <>
                  <circle cx="312" cy="62" r="4" className="ds-chart-point--ai" />
                  <circle cx="392" cy="40" r="4" className="ds-chart-point--ai" />
                </>
              ) : null}
            </svg>
            <div className="ds-chart-legend">
              <Badge tone="brand">实线：确定性 MES 实测</Badge>
              {version === 2 ? <Badge tone="ai">虚线：✦ AI 推演预测</Badge> : null}
            </div>
          </div>
        </ArtifactPanel>
      }
    />
  );
}
