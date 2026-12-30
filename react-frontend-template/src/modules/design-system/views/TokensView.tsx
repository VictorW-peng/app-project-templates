import { Badge, Card } from '../../../shared/ui';

const swatches = [
  { name: '品牌主蓝', token: '--app-color-brand', mod: 'brand' },
  { name: '品牌悬停', token: '--app-color-brand-hover', mod: 'brand-hover' },
  { name: '品牌浅底', token: '--app-color-brand-subtle', mod: 'brand-subtle' },
  { name: 'AI 强调色', token: '--app-color-ai-accent', mod: 'ai-accent' },
  { name: 'AI 推演浅底', token: '--app-color-ai-surface', mod: 'ai-surface' },
  { name: '页面冷岩灰画布', token: '--app-color-bg-page', mod: 'bg-page' },
  { name: '卡片主表面', token: '--app-color-bg-container', mod: 'bg-container' },
  { name: '次级表面', token: '--app-color-bg-subtle', mod: 'bg-subtle' },
  { name: '静音底色', token: '--app-color-bg-muted', mod: 'bg-muted' },
  { name: '成功语义', token: '--app-color-success', mod: 'success' },
  { name: '告警语义', token: '--app-color-warning', mod: 'warning' },
  { name: '危险语义', token: '--app-color-danger', mod: 'danger' },
];

export function TokensView() {
  return (
    <div className="ds-showcase-stack">
      <Card
        title="清透秩序蓝（Precision Hybrid）语义色阶"
        subtitle="切换顶部主题即可实时检视亮 / 暗双模式映射，所有色块仅通过 var(--app-*) 渲染"
      >
        <div className="ds-swatch-grid">
          {swatches.map((item) => (
            <div key={item.token} className="ds-swatch">
              <div className={`ds-swatch__chip ds-swatch__chip--${item.mod}`} />
              <span className="ds-swatch__name">{item.name}</span>
              <code className="ds-swatch__var">{item.token}</code>
            </div>
          ))}
        </div>
      </Card>

      <Card title="收敛字阶与等宽数值规范" subtitle="拒绝巨型标题，核心数字与编号启用 tabular-nums">
        <div className="ds-type-list">
          <div className="ds-type-row">
            <span className="ds-type-sample--page">页面标题 Page Title（22px / 600）</span>
            <code>--app-font-size-page-title</code>
          </div>
          <div className="ds-type-row">
            <span className="ds-type-sample--section">区块标题 Section Title（16px / 600）</span>
            <code>--app-font-size-section-title</code>
          </div>
          <div className="ds-type-row">
            <span className="ds-type-sample--card">卡片标题 Card Title（15px / 600）</span>
            <code>--app-font-size-card-title</code>
          </div>
          <div className="ds-type-row">
            <span className="ds-type-sample--body">
              正文 Body（14px / 400）· 编号 <code>LOT-2026-0418</code> · 良率{' '}
              <span className="tabular-num">98.64%</span>
            </span>
            <code>--app-font-size-body</code>
          </div>
          <div className="ds-type-row">
            <span className="ds-type-sample--caption">表头与辅助信息 Caption（12px）</span>
            <code>--app-font-size-xs</code>
          </div>
        </div>
      </Card>

      <Card title="圆角梯度（6 / 8 / 12 / 16px）与四类标准页面骨架">
        <div className="ds-showcase-stack">
          <div className="ds-radius-grid">
            <div className="ds-radius-box ds-radius-box--sm">6px · --app-radius-sm</div>
            <div className="ds-radius-box ds-radius-box--container">
              8px · --app-radius-container
            </div>
            <div className="ds-radius-box ds-radius-box--card">12px · --app-radius-card</div>
            <div className="ds-radius-box ds-radius-box--modal">16px · --app-radius-modal</div>
          </div>
          <div className="table-scroll">
            <table className="data-table" aria-label="四类标准页面骨架速查">
              <thead>
                <tr>
                  <th>骨架类型</th>
                  <th>路由声明</th>
                  <th>典型组合</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td className="cell-title">1. 标准数据与管理页</td>
                  <td>
                    <Badge tone="brand">layout: contained</Badge>
                  </td>
                  <td>1280px 居中 · PageHeader + StatCard + FilterBar + Table</td>
                </tr>
                <tr>
                  <td className="cell-title">2. 业务+副驾协同工作台</td>
                  <td>
                    <Badge tone="ai">layout: fluid</Badge>
                  </td>
                  <td>全宽 · SplitWorkspace 左表右副驾（ComposerBox + StepTrace + ConfirmCard）</td>
                </tr>
                <tr>
                  <td className="cell-title">3. 对话+产物分屏画布</td>
                  <td>
                    <Badge tone="ai">layout: fluid</Badge>
                  </td>
                  <td>全宽 · 左对话流 + 右 ArtifactPanel（双信任标识与版本回溯）</td>
                </tr>
                <tr>
                  <td className="cell-title">4. 零壳嵌入视图</td>
                  <td>
                    <Badge tone="neutral">/embed</Badge>
                  </td>
                  <td>EmbedShell 剥离独立导航，按宿主高度自动同步</td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      </Card>
    </div>
  );
}
