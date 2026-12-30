Status: ready-for-agent
Blocked by: 15 Java 离线交付与派生回归、16 Python 离线交付与派生回归、17 宿主接入和助手追加

# 18: 派生项目跨仓联验与收尾

**What to build:** 配合平台逐项完成 A01–A11。

- [ ] Java、Python 均实测追加、跨版升级、定制保护、角色与会话保留和未授权拒绝。
- [ ] 五组合区分登录、助手与真实对话，记录轻量三域的外仓证据、评审修复与未验项，同步当前文档和交付状态。
- [ ] 外部前置为平台确认三仓固定提交与获准资源，按版本记录实测结果。
- [ ] 完成入口验证、自审、评审复验与文档同步，区分静态和真实运行证据。

## Comments

2026-12-28 平台批准拆分。依赖三仓固定版本。

2026-12-29 完成本仓独立部分与 A01–A11 证据核对，见[交审前自测记录](../verification.md)。跨仓联验、独立评审与复核仍由平台统筹，不提前关单。

第 1 轮 R01–R08 与 Java 共享函数换行问题已由实施人修正，按号证据、未采纳项及限制见[复测记录](../verification.md)。待平台独立复核与固定版本联验。

### 第 2 轮复审与平台联验补证

Carbon high 对应用 `f1cea6d` 的[第 2 轮复审](../review.md)结论为**代码评审通过，验收待完成**。R01–R08 已核实，A01–A11 仍按原记录保留待验。以下为平台提供的 Windows 联验证据，使用 Python 3.13.9 与独立 PostgreSQL 17.12 测试库。

初次生成见[平台分支联验记录](https://github.com/VictorW-peng/ai-agent-platform/blob/7cc36614600cab2e11c3cccc2d7c35bcd0bd6cb1/docs/workflows/project-initialization.md#分支联验记录)。最初的 React + Java、React + Python 和轻量项目使用初始化器 `7cd4767`、应用 `b403be7`。另两套新建即带助手的项目用 `00d33ed`、`0f41b97` 和 Agent `b27416f`，其中 Agent 使用 SQLite。

随后平台用初始化器 `23f98de` 在隔离 QA 分支执行 `template-diff` 和 dry-run，只同步未定制文件，按需合并启动声明和公开配置，保留原业务和私有值。下列升级均完成 `template-finalize` 并通过 `doctor`。

| 原项目 | 同库追加和升级顺序 |
| --- | --- |
| Java + React | 保留默认 `public` 旧库和 CRLF 函数体。Agent `d87b42a` 仍拒绝，`d195f86` 追加成功。应用 `b403be7` → `f1cea6d`，框架 3 → 4。 |
| Python + React | Agent `b27416f` 首次追加成功，升到 `d87b42a` 后复验。应用 `b403be7` → `f1cea6d`、框架 003 → 004 时仍使用 `d87b42a`。 |
| React + Agent 轻量 | Agent `b27416f` → `d87b42a` → `d195f86`，另验成员与台账查询。 |

两个追加项目中应用和助手的目标标识均与各自库内标识一致，两个追加项目和轻量项目的三域均就绪。非交互启动后原首管可登录。未登录访问助手返回 401，授权后访问 `app` 和会话列表返回 200，缺模型发送返回 `503 model_not_configured`，退出后复用原凭据返回 401。

固定初始化器 `1636fb6`、应用 `f1cea6d`、Agent `d195f86` 重新生成五组合，均通过 `doctor`。其中 Python + React + Agent 的新前端复用本次相同锁和包配置的离线 `npm ci` 依赖，经根 `dev.ps1 start local -Services frontend` 启动，对接上表已升级的 Python 组合。Chromium 实测登录、打开助手抽屉、显示缺模型提示、保留草稿，按 Enter 未发请求。

固定版本五组合仍缺全套重新联机证据。已配置模型对话、真实外部身份、生产镜像及其他未覆盖项继续按评审记录跟进。
