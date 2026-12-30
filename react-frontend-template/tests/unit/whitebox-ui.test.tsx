import { fireEvent, render, screen } from '@testing-library/react';
import { useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { ThemeProvider } from '../../src/app/providers/theme-provider';
import DesignSystemPage from '../../src/modules/design-system/DesignSystemPage';
import {
  ArtifactPanel,
  ComposerBox,
  InlineConfirmCard,
  StepTrace,
} from '../../src/shared/blocks';
import { useThemePreferences } from '../../src/shared/theme/theme-preferences';
import {
  createAntdComponentToken,
  createAntdThemeToken,
} from '../../src/shared/theme/theme-tokens';
import { contrastRatio, resolveAccessibleBrandColor } from '../../src/shared/theme/theme-utils';
import { restoreFocusToTrigger, SearchInput } from '../../src/shared/ui';

afterEach(() => {
  window.localStorage.clear();
  delete document.documentElement.dataset.theme;
  delete document.documentElement.dataset.density;
});

function ThemeToggleHarness() {
  const { themeMode, density, setThemeMode, setDensity } = useThemePreferences();
  return (
    <div>
      <span data-testid="prefs">{`${themeMode}:${density}`}</span>
      <button type="button" onClick={() => setThemeMode('dark')}>
        switch-dark
      </button>
      <button type="button" onClick={() => setDensity('compact')}>
        switch-compact
      </button>
    </div>
  );
}

function FaultyChild({ broken }: { broken: boolean }) {
  if (broken) {
    throw new Error('broken artifact');
  }
  return <p>产物已恢复正常渲染</p>;
}

function RecoverableArtifactHarness() {
  const [broken, setBroken] = useState(true);
  return (
    <ArtifactPanel title="可恢复产物" trustSource="ai" onRetry={() => setBroken(false)}>
      <FaultyChild broken={broken} />
    </ArtifactPanel>
  );
}

describe('whitebox UI, theme preferences and design-system showcase', () => {
  it('toggles theme mode and density cleanly on documentElement in standalone mode', () => {
    const { rerender } = render(
      <ThemeProvider theme={{ theme: 'light', brandColor: '#2563eb' }}>
        <ThemeToggleHarness />
      </ThemeProvider>,
    );

    expect(screen.getByTestId('prefs').textContent).toBe('light:comfortable');
    expect(document.documentElement.dataset.theme).toBe('light');
    expect(document.documentElement.dataset.density).toBe('comfortable');

    // 未保存本地偏好时，跟随外部传入主题变化。
    rerender(
      <ThemeProvider theme={{ theme: 'dark', brandColor: '#2563eb' }}>
        <ThemeToggleHarness />
      </ThemeProvider>,
    );
    expect(screen.getByTestId('prefs').textContent).toBe('dark:comfortable');

    fireEvent.click(screen.getByText('switch-compact'));
    expect(screen.getByTestId('prefs').textContent).toBe('dark:compact');
    expect(document.documentElement.dataset.density).toBe('compact');
  });

  it('ignores localStorage and syncs live host theme in iframe embedMode', () => {
    window.localStorage.setItem('app.ui.theme', 'dark');
    window.localStorage.setItem('app.ui.density', 'compact');

    const { rerender } = render(
      <ThemeProvider embedMode="iframe" theme={{ theme: 'light', brandColor: '#2563eb' }}>
        <ThemeToggleHarness />
      </ThemeProvider>,
    );

    expect(screen.getByTestId('prefs').textContent).toBe('light:comfortable');
    expect(document.documentElement.dataset.theme).toBe('light');
    expect(document.documentElement.dataset.density).toBe('comfortable');

    // 嵌入态点击切换不应改写本地存储或覆盖宿主主题。
    fireEvent.click(screen.getByText('switch-dark'));
    expect(document.documentElement.dataset.theme).toBe('light');

    rerender(
      <ThemeProvider embedMode="iframe" theme={{ theme: 'dark', brandColor: '#2563eb' }}>
        <ThemeToggleHarness />
      </ThemeProvider>,
    );
    expect(screen.getByTestId('prefs').textContent).toBe('dark:comfortable');
    expect(document.documentElement.dataset.theme).toBe('dark');
  });

  it('keeps exact 36px/31px control heights and WCAG AA dark brand contrast', () => {
    const comfortableToken = createAntdThemeToken({ isDark: false, density: 'comfortable' });
    const compactToken = createAntdThemeToken({ isDark: true, density: 'compact' });
    const compactComponents = createAntdComponentToken('compact');

    expect(comfortableToken.controlHeight).toBe(36);
    expect(comfortableToken.controlHeightSM).toBe(30);
    expect(compactToken.controlHeight).toBe(31);
    expect(compactToken.controlHeightSM).toBe(26);
    expect(compactComponents.Select.controlHeight).toBe(31);
    expect(compactComponents.Button.controlHeight).toBe(31);

    expect(resolveAccessibleBrandColor(' #2563EB ', true)).toBe('#3b82f6');
    const liftedDarkCustom = resolveAccessibleBrandColor('#123456', true);
    expect(contrastRatio(liftedDarkCustom, '#121927')).toBeGreaterThanOrEqual(4.5);
  });

  it('blocks IME composition Enter in ComposerBox while allowing normal Enter', () => {
    const onSend = vi.fn();
    render(<ComposerBox value="测试中文" onChange={() => undefined} onSend={onSend} />);
    const textarea = screen.getByRole('textbox', { name: '对话输入框' });

    fireEvent.keyDown(textarea, { key: 'Enter', isComposing: true });
    fireEvent.keyDown(textarea, { key: 'Enter', keyCode: 229 });
    expect(onSend).not.toHaveBeenCalled();

    fireEvent.keyDown(textarea, { key: 'Enter', isComposing: false });
    expect(onSend).toHaveBeenCalledTimes(1);
  });

  it('masks raw detail in StepTrace when status is hidden', () => {
    render(
      <StepTrace
        defaultExpanded
        steps={[
          {
            id: 'h1',
            label: '读取值班通讯录',
            status: 'hidden',
            detail: 'SECRET_PHONE_13800138000',
          },
        ]}
      />,
    );

    expect(screen.queryByText(/SECRET_PHONE_13800138000/)).toBeNull();
    expect(screen.getByText('受权限或脱敏策略限制，该步骤输出已隐藏。')).toBeTruthy();
  });

  it('locks InlineConfirmCard when remainingSeconds reaches zero', () => {
    const onApprove = vi.fn();
    const onReject = vi.fn();
    render(
      <InlineConfirmCard
        actionName="暂停上片"
        target="CH-04"
        params={[{ label: '优先级', value: 'P1' }]}
        impact="仅暂停后续上片"
        status="pending"
        remainingSeconds={0}
        onApprove={onApprove}
        onReject={onReject}
      />,
    );

    const approveBtn = screen.getByRole('button', { name: '批准执行' }) as HTMLButtonElement;
    const rejectBtn = screen.getByRole('button', { name: '拒绝' }) as HTMLButtonElement;
    expect(approveBtn.disabled).toBe(true);
    expect(rejectBtn.disabled).toBe(true);
    expect(screen.getByText('已超时失效')).toBeTruthy();
    fireEvent.click(approveBtn);
    expect(onApprove).not.toHaveBeenCalled();
  });

  it('supports SearchInput clear, StepTrace toggle, ComposerBox chips and InlineConfirmCard callbacks', () => {
    const onSearchChange = vi.fn();
    const onRemoveChip = vi.fn();
    const onApprove = vi.fn();

    render(
      <div>
        <SearchInput value="LOT-1" onChange={onSearchChange} />
        <StepTrace
          steps={[{ id: 's1', label: '检索 MES 良率', status: 'available', durationMs: 120 }]}
        />
        <ComposerBox
          value="请分析"
          onChange={() => undefined}
          onSend={() => undefined}
          contexts={[{ id: 'lot-1', label: 'LOT-1' }]}
          onRemoveContext={onRemoveChip}
        />
        <InlineConfirmCard
          actionName="暂停上片"
          target="CH-04"
          params={[{ label: '优先级', value: 'P1' }]}
          impact="仅暂停后续上片"
          status="pending"
          remainingSeconds={30}
          onApprove={onApprove}
        />
      </div>,
    );

    fireEvent.click(screen.getByRole('button', { name: '清空搜索' }));
    expect(onSearchChange).toHaveBeenCalledWith('');

    expect(screen.queryByText('检索 MES 良率')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: /推理与工具调用轨迹/ }));
    expect(screen.getByText('检索 MES 良率')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: '移除上下文 LOT-1' }));
    expect(onRemoveChip).toHaveBeenCalledWith('lot-1');

    fireEvent.click(screen.getByRole('button', { name: '批准执行' }));
    expect(onApprove).toHaveBeenCalledTimes(1);
  });

  it('recovers ArtifactPanel after ErrorBoundary catches a crash when onRetry clears fault', () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    try {
      render(<RecoverableArtifactHarness />);
      expect(screen.getByText('产物视图渲染异常')).toBeTruthy();
      expect(screen.getByText('✦ AI 推演')).toBeTruthy();

      fireEvent.click(screen.getByRole('button', { name: '尝试恢复' }));
      expect(screen.getByText('产物已恢复正常渲染')).toBeTruthy();
    } finally {
      spy.mockRestore();
    }
  });

  it('restores focus to trigger safely without hijacking active controls', async () => {
    render(
      <div>
        <button type="button">触发按钮</button>
        <button type="button">其他控件</button>
      </div>,
    );
    const trigger = screen.getByRole('button', { name: '触发按钮' });
    const other = screen.getByRole('button', { name: '其他控件' });

    document.body.focus();
    restoreFocusToTrigger(trigger);
    await Promise.resolve();
    expect(document.activeElement).toBe(trigger);

    other.focus();
    restoreFocusToTrigger(trigger);
    await Promise.resolve();
    expect(document.activeElement).toBe(other);
  });

  it('renders DesignSystemPage, freezes per-batch confirm snapshots, and switches all 4 views', () => {
    render(
      <ThemeProvider theme={{ theme: 'light', brandColor: '#2563eb' }}>
        <DesignSystemPage />
      </ThemeProvider>,
    );

    expect(screen.getByText('Agentic UI 设计系统样板间')).toBeTruthy();
    expect(screen.getByText('产线批次监控台账')).toBeTruthy();

    // 批准 LOT-2026-0418 后切到 LOT-2026-0419，确认状态按批次隔离不串改目标。
    fireEvent.click(screen.getByRole('button', { name: '批准执行' }));
    expect(screen.getByText(/已批准（LOT-2026-0418/)).toBeTruthy();

    fireEvent.click(screen.getByText('LOT-2026-0419'));
    expect(screen.getByText(/目标对象：LOT-2026-0419/)).toBeTruthy();
    expect(screen.getByRole('button', { name: '批准执行' })).toBeTruthy();

    fireEvent.click(screen.getByText('LOT-2026-0418'));
    expect(screen.getByText(/已批准（LOT-2026-0418/)).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: '2. 对话+产物分屏画布' }));
    expect(screen.getByText('对话驱动分析流')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: '3. 6+6 白盒与 Antd 展示墙' }));
    expect(screen.getByText('同排等高控件与 Ant Design 协同校验')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: '4. Token 刻度与骨架速查' }));
    expect(screen.getByText('清透秩序蓝（Precision Hybrid）语义色阶')).toBeTruthy();
  });
});
