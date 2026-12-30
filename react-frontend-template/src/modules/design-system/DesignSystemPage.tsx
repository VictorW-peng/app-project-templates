import { Monitor, Moon, Sparkles, Sun } from 'lucide-react';
import { useState } from 'react';
import { PageHeader } from '../../shared/blocks';
import type { ThemeMode } from '../../shared/config/runtime-config-types';
import { useThemePreferences } from '../../shared/theme/theme-preferences';
import type { DensityMode } from '../../shared/theme/theme-utils';
import { Badge, Segmented } from '../../shared/ui';
import '../../shared/components/management/management.css';
import './design-system.css';
import { CanvasView } from './views/CanvasView';
import { ComponentsView } from './views/ComponentsView';
import { TokensView } from './views/TokensView';
import { WorkbenchView } from './views/WorkbenchView';

type ShowcaseTab = 'workbench' | 'canvas' | 'components' | 'tokens';

export default function DesignSystemPage() {
  const [tab, setTab] = useState<ShowcaseTab>('workbench');
  const { themeMode, density, setThemeMode, setDensity } = useThemePreferences();

  return (
    <section className="ds-page">
      <PageHeader
        title="Agentic UI 设计系统样板间"
        description="基于真实 src/shared/ui（6 原语）与 src/shared/blocks（6 积木）拼装的交互式视觉参考；仅开发环境注册，生产构建自动摇树剔除。"
        badge={
          <Badge tone="ai" icon={<Sparkles size={11} />}>
            清透秩序蓝 · Precision Hybrid
          </Badge>
        }
        actions={
          <div className="ds-prefs">
            <Segmented<ThemeMode>
              size="sm"
              ariaLabel="外观主题切换"
              value={themeMode}
              onChange={setThemeMode}
              options={[
                { value: 'light', label: '明亮', icon: <Sun size={13} /> },
                { value: 'dark', label: '深色', icon: <Moon size={13} /> },
                { value: 'auto', label: '系统', icon: <Monitor size={13} /> },
              ]}
            />
            <Segmented<DensityMode>
              size="sm"
              ariaLabel="信息密度切换"
              value={density}
              onChange={setDensity}
              options={[
                { value: 'comfortable', label: '标准 36px' },
                { value: 'compact', label: '紧凑 31px' },
              ]}
            />
          </div>
        }
      />

      <div className="ds-toolbar">
        <Segmented<ShowcaseTab>
          ariaLabel="样板间场景切换"
          value={tab}
          onChange={setTab}
          options={[
            { value: 'workbench', label: '1. 业务+副驾协同工作台' },
            { value: 'canvas', label: '2. 对话+产物分屏画布' },
            { value: 'components', label: '3. 6+6 白盒与 Antd 展示墙' },
            { value: 'tokens', label: '4. Token 刻度与骨架速查' },
          ]}
        />
      </div>

      {tab === 'workbench' ? <WorkbenchView /> : null}
      {tab === 'canvas' ? <CanvasView /> : null}
      {tab === 'components' ? <ComponentsView /> : null}
      {tab === 'tokens' ? <TokensView /> : null}
    </section>
  );
}
