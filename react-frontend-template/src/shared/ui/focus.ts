/**
 * 在下拉菜单或弹窗关闭后，将焦点安全归还给原触发按钮。
 * 仅当当前焦点落回 body/html、位于待卸载弹层内或已脱离文档时归还，不抢占用户已主动点击的其他控件焦点。
 */
export function restoreFocusToTrigger(trigger: HTMLElement | null): void {
  if (!trigger || !trigger.isConnected) return;
  queueMicrotask(() => {
    if (!trigger.isConnected) return;
    const active = document.activeElement;
    if (
      !active ||
      active === document.body ||
      active === document.documentElement ||
      !active.isConnected ||
      Boolean(active.closest?.('.ant-dropdown, .ant-modal-wrap'))
    ) {
      trigger.focus();
    }
  });
}
