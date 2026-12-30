Status: ready-for-agent
Blocked by: 01-standards-tokens-and-whitebox-ui

# 02 · 模块生成器升级、契约守卫单测对齐与全量验证

详见同目录 `spec.md`。升级 `scripts/generate-module.mjs` 生成白盒起点，更新 `tests/team-guardrails.test.mjs` 等契约测试与 `combinations/react-agent` 对齐，同步平台主仓引用并执行全量门禁验证。

## Comments

- 2026-12-29，生成器支持三类页面骨架，兼容省略 `archetype` 的旧契约和既有密度值。已核验三份规范链接、生成代码类型、组合清单和锁文件中的 `clsx` 与 `lucide-react`。主仓两处引用已同步，旧文件名只用于防止已删规范回流的测试。
- 2026-12-29，独立审核修复。P1-7 按解析后的路径检查导入，仅豁免 `src/app/modules/registry.ts`，已纳入 `npm test` 和 `verify`。P2-4 保留契约密度值，三种骨架均随全局密度调整间距。首轮全量测试发现批次行仅支持鼠标，补上白盒按钮后已验证 Enter 切换和副驾绑定。组件墙按 Select 过渡结束后的尺寸比较，四档同排等高。菜单及弹窗焦点归还、iframe 主题同步和独立偏好隔离均通过。
- Windows 最终复验通过 `npm run check`、`.\service.ps1 verify` 和 `.\service.ps1 build production`。控制器 21/21、Node 74/74、Vitest 44 个文件 171/171、Chromium 52/52。生产 JS 入口 42,320 B、首屏静态依赖图 760,793 B、最大分块 326,923 B、总量 799,428 B，符合原预算。通用规范测试 4/4，主仓文档校验通过。未发现残留服务。覆盖范围和环境限制见[前端状态](../../../react-frontend-template/docs/STATUS.md#最近验证)。尚未提交。
