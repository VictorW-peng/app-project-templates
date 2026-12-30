import { Dropdown, Modal, Select } from 'antd';
import { ChevronDown, Plus, Sparkles, Trash2 } from 'lucide-react';
import { useState } from 'react';
import {
  Badge,
  Button,
  Card,
  Input,
  SearchInput,
  Segmented,
  StatCard,
  StateView,
  type StateViewKind,
} from '../../../shared/ui';

export function ComponentsView() {
  const [size, setSize] = useState<'md' | 'sm'>('md');
  const [search, setSearch] = useState('LOT-2026');
  const [segment, setSegment] = useState('all');
  const [stateKind, setStateKind] = useState<StateViewKind>('empty');
  const [modalOpen, setModalOpen] = useState(false);

  return (
    <div className="ds-showcase-stack">
      <Card
        title="同排等高控件与 Ant Design 协同校验"
        subtitle="切换顶部密度，比较常规和小号控件与 Ant Design 选择器的高度。"
        extra={
          <Segmented<'md' | 'sm'>
            ariaLabel="控件尺寸"
            size="sm"
            value={size}
            onChange={setSize}
            options={[
              { value: 'md', label: '常规' },
              { value: 'sm', label: '小号' },
            ]}
          />
        }
      >
        <div className="ds-align-row" role="group" aria-label="同排等高控件">
          <Input size={size} placeholder="标准输入框" aria-label="示例输入框" />
          <SearchInput size={size} value={search} onChange={setSearch} aria-label="示例搜索框" />
          <Select
            size={size === 'sm' ? 'small' : 'middle'}
            aria-label="Antd 选择器"
            className="ds-select"
            defaultValue="fab2"
            options={[
              { value: 'fab1', label: 'FAB-01 产线' },
              { value: 'fab2', label: 'FAB-02 产线' },
            ]}
          />
          <Segmented
            size={size}
            value={segment}
            onChange={setSegment}
            options={[
              { value: 'all', label: '全部' },
              { value: 'ai', label: 'AI 标记' },
            ]}
          />
          <Button size={size} variant="primary" icon={<Plus size={14} />}>
            主操作
          </Button>
          <Button size={size} variant="secondary">次操作</Button>
          <Button size={size} variant="ai" icon={<Sparkles size={14} />}>
            AI 推演
          </Button>
          <Button size={size} variant="ghost">幽灵按钮</Button>
          <Button size={size} variant="danger" icon={<Trash2 size={14} />}>
            危险动作
          </Button>
          <Button size={size} variant="primary" loading>
            提交中
          </Button>
          <Dropdown
            menu={{
              items: [
                { key: 'export', label: '导出 CSV 快照' },
                { key: 'modal', label: '打开 Antd 弹窗示例' },
              ],
              onClick: ({ key }) => {
                if (key === 'modal') setModalOpen(true);
              },
            }}
          >
            <Button size={size} variant="secondary">
              Antd 菜单
              <ChevronDown size={14} />
            </Button>
          </Dropdown>
        </div>
      </Card>

      <Card title="六态 Badge 语义胶囊" subtitle="覆盖确定性状态与 ✦ AI 推演认知边界">
        <div className="ds-align-row">
          <Badge tone="neutral">默认中性</Badge>
          <Badge tone="brand">品牌确定态</Badge>
          <Badge tone="success" dot>
            运行健康
          </Badge>
          <Badge tone="warning" dot>
            阈值告警
          </Badge>
          <Badge tone="danger" dot>
            阻断异常
          </Badge>
          <Badge tone="ai" icon={<Sparkles size={11} />}>
            ✦ AI 推演洞察
          </Badge>
        </div>
      </Card>

      <div className="ds-card-grid">
        <Card title="默认容器卡片" subtitle="surface=default · 1px 微边框">
          用于常规结构化业务数据、表格与配置表单。
        </Card>
        <Card surface="subtle" title="次级浅底卡片" subtitle="surface=subtle · 弱化层级">
          用于辅助说明、筛选摘要与只读回执区块。
        </Card>
        <Card
          surface="ai"
          title="AI 推演表面卡片"
          subtitle="surface=ai · 微光认知边界"
          extra={<Badge tone="ai">✦ AI</Badge>}
        >
          明确提示内容来自模型推理或预测，与确定性源系统事实隔离。
        </Card>
      </div>

      <div className="ds-card-grid">
        <StatCard label="等宽数值指标" value="12,480.50" unit="片" delta="+4.2%" deltaTone="success" />
        <StatCard label="错误率对比" value="0.08%" delta="-0.02%" deltaTone="brand" hint="tabular-nums 对齐" />
        <StatCard
          surface="ai"
          label="AI 根因命中率"
          value="91.6%"
          delta="✦ 模型评估"
          deltaTone="ai"
        />
      </div>

      <Card
        title="StateView 统一四态反馈"
        extra={
          <Segmented
            size="sm"
            value={stateKind}
            onChange={(val) => setStateKind(val)}
            options={[
              { value: 'loading', label: '加载中' },
              { value: 'empty', label: '空数据' },
              { value: 'error', label: '失败可重试' },
              { value: 'forbidden', label: '无权限' },
            ]}
          />
        }
      >
        <StateView
          kind={stateKind}
          compact
          title={
            stateKind === 'loading'
              ? '正在同步最新产线台账…'
              : stateKind === 'empty'
                ? '当前筛选条件下无匹配记录'
                : stateKind === 'error'
                  ? '无法获取设备监控指标'
                  : '当前账号缺少查看该区域的权限'
          }
          description="所有状态共用统一间距、语义图标与无障碍 live region。"
          action={
            stateKind === 'error' ? (
              <Button variant="primary" size="sm" onClick={() => setStateKind('loading')}>
                重新加载
              </Button>
            ) : undefined
          }
        />
      </Card>

      <Modal
        open={modalOpen}
        title="Ant Design 主题协同弹窗"
        okText="确认"
        cancelText="关闭"
        onOk={() => setModalOpen(false)}
        onCancel={() => setModalOpen(false)}
      >
        <p>重交互弹层继续直接复用 antd@6.3.6，其圆角、边框、暗色算法与紧凑密度由 ThemeProvider 同步驱动。</p>
      </Modal>
    </div>
  );
}
