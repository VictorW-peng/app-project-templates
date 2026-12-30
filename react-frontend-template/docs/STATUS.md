# 前端模板状态

## 当前实现

- 2026-12-30，Windows 安装和启动直接用 .NET 验证依赖，兼容已有安装记录。PowerShell 5.1 和 7 均通过控制脚本测试，覆盖缺少 `Get-FileHash` 和锁文件变化。独立模板在首次安装中断后用 `.\service.ps1 start local` 恢复，重复启动复用原进程。浏览器访问 `http://127.0.0.1:15010/app` 显示登录页，经前端代理访问 Java 就绪接口返回 `UP`。未使用真实账号登录。

- 2026-12-30，基座采用[清透秩序蓝设计系统](standards/ui/agentic-ui-design-system.md)（含单文件离线交互手册 [`agentic-ui-design-system.html`](standards/ui/agentic-ui-design-system.html)）与[技术栈架构选型决策](standards/frontend/agentic-frontend-stack-decisions.md)，支持明亮、深色、跟随系统和标准 36px、紧凑 31px 两种密度。[白盒组件库](standards/frontend/whitebox-component-standard.md)提供 6 类原语和 6 类积木，统一以 `lucide-react` 为唯一业务图标库，移除顶层 `@ant-design/icons` 暴露与 `shared/components` 旧重复包装，同步对齐 `combinations/react-agent` 组合锁与防漂移门禁。开发态可在 `/app/design-system` 切换场景。模块生成器按 `design.archetype` 生成数据工作台（默认）、副驾工作台或产物画布。契约保留 `design.density`，生成页面的间距跟随全局密度。
- `npm test` 和 `verify` 按解析后的导入路径检查基座边界。只有 `src/app/modules/registry.ts` 可直接引用 `src/modules/`，宿主内部的 `src/app/modules/` 引用不受影响。

- 2026-12-29，隔离派生侧栏实测根路径及子路径的无模型提示、503、草稿保留、身份切换与重连，接口均模拟。基座与仅 API 组合不增加助手依赖，真实模型对话需平台联验。

- 启动声明 v2。Vite 直接解析选定私有文件并限制浏览器输入。开发 runtime-config.json 携带三项身份头。2026-12-29 Windows verify、根路径和 /tools/ 生产构建、预算及测试标记扫描通过。Playwright /tools/ 导航、登录模拟与三头检查共 3 项通过。Vite 加载时拒绝 public 下的私有文件和链接。开发镜像使用 development 阶段和 UID 10001，默认生产阶段沿用 Nginx。容器内写入、Nginx 与镜像分层待 Linux 实测。

- React + Java 独立网页通过本地账号和密码登录，直接进入只读工装台账。用户菜单按权提供成员管理、角色与权限以及退出登录。切回窗口和从管理页返回业务时不额外核验登录。连续 5 分钟没有操作后，首次点击或按键在后台核验一次，页面保持可见。宿主的受保护请求等到账号、角色和权限核对一致后再发出。登录后由服务端管理 HttpOnly Cookie。前端快照和类型来自 Java Springdoc 的 system 组。
- 根目录 `service.sh` 和 `service.ps1` 统一管理安装、验证、构建、启停与清理。local/test 使用 Vite，Linux 原生生产与镜像共用 Nginx 模板。
- 构建写入固定的应用路径、对应环境的公开配置和接入清单。部署可替换公开配置和上游，无需重编译。交付边界见[交付指南](delivery.md)。

- 可选业务操作区按模块清单的 `businessSlot` 和独立权限加载。普通模板和仅 API 组合保留原依赖。角色页依据业务权限目录勾选，确认同一身份和授权后保留未保存的编辑。代理和组合预算见[宿主契约](host-contract.md)。

- 可选芯境首跳与失败标签隔离、按权限开通和关联位于现有登录及成员页。默认模式无额外身份请求。选配管理类型与基础快照独立，Python 派生使用已有环境导出 application 范围。配置和验证命令见[宿主契约](host-contract.md#可选的芯境网页入口)。

## 最近验证

- 2026-12-30，独立源码新增 `update [local]` 并补齐已有三套环境文件时 `start`/`run local` 的安全同步（单一声明驱动 `scripts/setup_local.py`，五模板字节一致）。Windows 离线实测引擎同步 8 项 + 原有首次引导 4 项、`SETUP_LOCAL_UPDATE=1` 依赖跳过/失效重装、PowerShell 5.1/7 与 Git Bash `tests/ops/setup_launcher.py` 3 组、Windows 控制脚本 23 项、工程结构与指南测试 9 项均通过；WSL CentOS 10 通过 `tests/ops/setup_launcher.py bash`、`tests/ops/service-contract.sh` 与 Linux 依赖跳过回归。未执行真实联网重装、常驻启停或发布打包。

- 2026-12-30，Windows，Chromium 模拟接口验证普通聚焦不触发登录核验，闲置后首次操作只核验一次，编辑和滚动位置保留。换人或撤权时取消等待中的提交。控制脚本 23 项、Node 72 项、Vitest 173 项、独立网页 Playwright 42 项通过，生产构建和预算通过。侧栏派生工程另通过根路径 5 项和 `/tools/` 下 9 项。本轮未连接真实后端。

- 2026-12-29，独立源码新增 `setup [local]`，首次 `start` 或 `run` 可在加锁前继续本地初始化。Windows PowerShell 5.1、PowerShell 7 和 Git Bash 的 `tests/ops/setup_launcher.py` 均通过，使用隔离副本、模拟引擎与控制器终点，覆盖失败阻断、成功续行和跳过条件。工程结构测试 6 项通过。本轮未在原生 Linux 验证，真实安装与启动由平台联验。

- 2026-12-29，Windows verify 通过，控制器 21、Node 72、Vitest 161 项。无 build.env 默认构建和 /tools/ 生产构建通过，另验业务必填、仅文件选择 /tools/ 的 Vite 健康路径和 3 项 Playwright 模拟。Nginx 入口仅做语法与静态检查。

- 2026-12-30，Windows，`.\service.ps1 install`、`.\service.ps1 verify`、`.\service.ps1 build production` 与 `npm run test:e2e` 全部通过。控制器 21/21、Node 80/80、Vitest 44 个文件 171/171、Chromium 52/52，初始化器 `chat_pair` / `_patch_guardrails` / `proxy_edits` 离线契约核验通过。生产 JS 入口 42,320 B、首屏静态依赖图 760,793 B、最大分块 326,923 B、总量 799,428 B，符合原预算。验证后未发现残留服务。仍有 jsdom 样式解析和 Vite 配置加载器兼容性提示。
- Chromium 使用模拟 API。样板间 4 个场景覆盖两种主题、两种密度、1440×900 和 390×844，32 组均无 axe serious / critical 违规或页面横向溢出。桌面组件墙实测 Button、Input、SearchInput、Segmented 和 Ant Design Select 同排等高，标准常规/小号为 36/30px，紧凑为 31/26px。
- Enter 可切换工作台批次。用户菜单、新建成员及新建角色弹窗按 Escape 关闭后焦点返回原按钮。嵌入页收到 `platform:init` 和 `platform:set-theme` 后实时切换主题，独立模式的主题与密度偏好保持不变。

- 2026-12-27，第六批容器验收。已在 Dockerfile 和 `.dockerignore` 中补齐 `scripts/bundle-budget.mjs`。Windows 离线镜像输入、预算与代理检查 25/25，`/tools/` 生产构建通过，脚本总量 794,626 B。已核对构建产物与 Nginx 启动脚本语法。实际镜像构建、只读配置挂载和健康检查待平台在 WSL 验证。

- 2026-12-27，芯境授权增量。已同步 Java 03:24 的选配管理类型。授权成功或冲突后取消旧列表请求并重新加载，未保存输入支持确认退出，预关联校验首尾空白和 UTF-8 字节数。两份 api:check、类型及定向 lint 通过。根路径芯境浏览器 15/15，子路径复验迟到响应和主体边界通过。本轮完整门禁留平台复核。

- 2026-12-27，Windows，芯境选配。Java system 与 xinjing 文件分别验证，选配只生成成员管理操作。模拟浏览器根路径 33/33、子路径 9/9，通过开通后再进入和冲突刷新复测。Ant Design 检查通过，保留示例原有 7 条弃用提示。普通宿主生产构建通过原预算，入口 33,372 B、静态图 759,020 B、总量 794,148 B。Nginx 仅检查模板和启动脚本语法。
- 本轮完整 Windows verify 的控制器 21 项、基础 api:check、类型、代码、样式与 Node 63 项通过，Vitest 158/161。旧示例的 CRUD、权限矩阵和运行状态读取超时，完整门禁未通过。上述两个文件最终单 worker 复验 7/7，保留原时限与断言。

- 2026-12-27，Windows，Node.js 24.18.0。显式指定 Java system 导出，公开 12 路径 14 操作。控制器 21 项、api:check、类型、ESLint、stylelint、Node 55 项、Vitest 43 文件 155 项通过。新增预算反例后 Node 全量 60 项通过。受控 Playwright 根路径 25/25、子路径 3/3，初始化器实装右侧栏另测 3/3。Ant Design CLI 通过，开发示例仍有 7 条弃用提示。
- 两个隔离副本按锁安装并通过类型与生产构建。普通宿主入口 31,611 B、静态图 757,251 B、总量 782,688 B。带右侧栏组合入口 34,605 B、静态图 775,674 B、基础 1,085,576 B、异步渲染器专属 3,376,505 B、全包 4,462,081 B。普通应用原预算不变。未连接实际后台、数据库或模型，未运行生产 Nginx。

- 2026-12-27，Windows，Node.js 24.18.0。R09 退出失败时按 me 复核换人，手动重试仅作用于仍匹配的成员和页面快照。R10 切页取消 Query，未取消的 403 按发起页处理并复核授权。两份相关集成测试 20/20，受控 Playwright 22/22，生产构建预算通过，入口 30,001 B、最大分块 338,488 B、JS 合计 780,660 B。
- 首批末项复核。复杂表单按段粘贴非关键文本，保留逐键输入、金额计算和原 30 秒限制。定向 22.41 秒、全文件中 28 秒及 Windows `verify` 中均通过。该次控制器 21 项、Java 导出对比、类型、ESLint、stylelint、Node 52 项通过，Vitest 146/148，旧示例 CRUD 与工作流超过原 10 秒限制。收窄同文件的重复查询后，随第二批完整验证通过。平台另行确认 R09/R10 真实复验通过。

- 2026-12-26，Node.js 24.18.0。前端快照与类型同步自 Java 的 12 条路径、14 个操作。Windows 显式指定 J1 导出的 `system.json` 执行 `.\service.ps1 verify` 通过。控制器 21 项、OpenAPI 对比、类型、ESLint、stylelint、Node 52/52、Vitest 41 文件 142/142 均通过。jsdom 仍有样式解析警告。
- 生产构建通过，入口 29,717 B、最大分块 338,488 B、JS 合计 780,276 B。Vite 提示未来原生配置加载器的扩展名要求。Ant Design 检查返回 0，既有开发参考示例有 7 处弃用提示。
- Playwright 模拟同源服务，根路径 19 项与额外 `/orders/` 1 项通过。已检查 1440 × 900 和 390 × 844、键盘菜单以及 5 页 axe 的严重与关键违规，未发现此级别问题。重开以持久 Cookie 恢复新上下文模拟。

### 此前部署验证（未覆盖本次独立会话改动）

- WSL CentOS 10、Docker 29.9.3、Compose 5.7.1。通过 Linux 控制器契约和 `tests/ops/compose-smoke.sh`，本地镜像在 127.0.0.1:15010 就绪。生产预检拒绝越界端口、local 运行配置及带路径的代理地址。
- 断网 Linux 验证容器，Node.js 24.24.0、npm 11.21.3、Nginx 1.30.9。复用容器内 npm 缓存，从源码执行 `bash service.sh install production`、预检、后台启动、状态查询、重启到 test 和停服均通过。local 和 production 前台运行中断后退出，日志跟踪中断后实例仍健康，清理保留依赖和日志。
- 断网 Linux 验证容器通过 `bash service.sh verify`，控制器契约、OpenAPI、类型、ESLint、样式、Node 52 项与 Vitest 113 项通过。用 `project_package` 组装的独立静态目录通过原生 production 安装、预检、启动、状态查询、访问 `/app` 和停止。原生包包含[配置与回退说明](../deploy/source/README.md)。
- WSL CentOS 10、Git 2.52.0。Linux Git 发布契约 7 项及临时业务项目按标签导出源码通过。用断网容器内的 Node.js 和 npm 从 `v1.0.0` 打包原生归档，检查静态产物、接入清单、Linux 入口、部署说明和版本清单通过。解压后将站点目录只读挂载到断网 Nginx 容器，配置校验通过，成功访问归档中的 runtime-config.json。
- Nginx 1.30.9、jq 1.8.2。根路径与 `/orders/` 镜像均通过 `tests/contract/nginx-smoke.py`，覆盖刷新、运行配置更新、接入清单、静态 404、模拟上游 403、查询与请求体、健康路径改写和 Agent 首帧实时转发。
- WSL CentOS 10 临时业务仓库以 `v1.0.0`（A）和 `v1.0.1`（B）调用 `scripts/release.py --artifact image` 导出归档，完成 `prepare --load`、`check` 和 `activate`。B 的错误配置在切换前被拒绝，A 的运行配置仍可访问。正常切换至 B 后模拟健康探针失败，从 A 的部署目录重新激活并确认访问恢复。未推送远程镜像。

## 联调范围

Windows 下的 v2 派生工程已与 Java、Python 后端及 PostgreSQL 做过浏览器登录和重启验证。带 Agent 的组合验证了缺少模型时的发送限制。闲置核验与权限变化的浏览器回归使用模拟接口，两组证据覆盖不同版本。

## 待验事项

- 真实会话撤销、来源及代理透传、审计、业务项目接入真实模型和正式视觉基线仍需专项验证。
- npm 安装时报告锁定依赖存在风险提示，尚未评估实际影响或变更依赖版本。
- 完整原生归档尚未在目标机解压验收。远程镜像仓库和目标机升级回退仍需在授权环境验收。
