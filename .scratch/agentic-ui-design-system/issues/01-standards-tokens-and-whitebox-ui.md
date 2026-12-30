Status: ready-for-agent
Blocked by: None

# 01 · 新版 Agentic UI/UX 规范、Token 底座、6+6 白盒组件与页面/样板间实装

详见同目录 `spec.md`。负责 `react-frontend-template` 的 `docs/standards/` 重构、`lucide-react` + `clsx` 接入、`tokens.css` 与 `ThemeProvider` 双主题/双密度、`src/shared/ui/`（6 原语）+ `src/shared/blocks/`（6 积木）、`AppShell`（`contained` / `fluid`）与基座页面换装，以及 `src/modules/design-system/`（`devOnly: true`）可视化样板间。

## Comments

- 2026-12-29，已实现清透秩序蓝双主题、标准与紧凑密度、6+6 白盒组件和开发样板间。浏览器回归修复了深色徽标及主按钮对比度、批次表键盘选择和顶栏用户名被挤压的问题。Chromium 在 1440×900 和 390×844 下分别检查两种主题、两种密度和四个场景，32 组均无 axe serious / critical 违规，页面及外壳无横向溢出。待独立评审。
