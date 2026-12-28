# AI 业务开发指南

本文随源码进入实际业务项目，帮助 AI coding agent 在既有架构内持续开发。项目初始化后，应结合真实业务更新本文中的项目事实和提示词占位项，但保留工具使用、实现约束和交付检查。

## 1. 开始工作的读取顺序

1. 阅读根 `AGENTS.md`。
2. 阅读目标目录最近的 `AGENTS.md`。
3. 阅读目标项目 README 和 AGENTS 引用的标准。
4. 搜索相似模块、测试、配置和 SQL Mapper 用法。
5. 检查 Git 现有改动，避免覆盖维护者内容。

代码和测试决定当前行为；README 解释使用方式；AGENTS 和标准约束修改方式。发现冲突时，先指出冲突并按最近的代码、测试及更高层 AGENTS 修复。

## 2. AI 可使用的项目工具

### 2.1. 依赖与测试

项目使用 Python 3.13 和 uv，依赖版本以 `uv.lock` 为唯一事实：

```bash
bash service.sh install        # 安装依赖并记录安装输入
bash service.sh verify         # 锁一致性 + Ruff + Pytest 完整验证
bash service.sh start local    # 本地启动（禁止直接运行 uvicorn）
bash service.sh stop           # 按 PID 身份校验停止
```

单个测试可运行 `uv run pytest tests/unit -q`；Windows 使用 [PowerShell 入口](../../scripts/windows/README.md) `.\service.ps1`，虚拟环境固定 `.venv-windows/`。

### 2.2. OpenAPI 导出

路由或响应模型变化后，从真实应用导出契约基线，不手工编写：

```bash
uv run python scripts/export_openapi.py --scope application --output <输出路径>
```

Windows 用 `.\.venv-windows\Scripts\python.exe` 替代 `uv run python`。派生前端设置 `OPENAPI_SOURCE` 指向导出文件后同步。省略 scope 为完整文档。认证契约变化同步仓库根 standards/auth-contract.md 与相关 OpenAPI 基线。

### 2.3. 数据访问

- 简单查询使用 SQLAlchemy 表达式，直接走 Repository。
- 稳定复杂查询按 [SQL Mapper 约定](../standards/sql-mapper.md) 外置到 `src/app/sql/`，语句名注册后由 Repository 调用 `fetch_all`、`fetch_one` 或 `execute`；PostgreSQL 与 Oracle 差异按 `.oracle.sql` 变体维护。

### 2.4. 开发风险控制

- 仅[受控入口](../startup.md)可对已确认的 PostgreSQL 专库执行审核后的版本化修订。禁止自动建库。业务请求、健康检查、安装、构建、打包和默认测试不执行迁移。Oracle 与外管仍由 DBA 负责。
- 本地服务必须使用目录自带脚本 `bash service.sh start local` / `bash service.sh stop`。禁止直接用 `uvicorn`、`kill`、`pkill` 或 `killall` 管理项目服务；测试框架为临时端口拉起的隔离子进程属于例外。
- 依赖安装、清理、构建和发布必须使用 `bash service.sh install`、`bash service.sh clean`、`bash service.sh build`、`scripts/release.py`，不得绕过安装记录校验。发布目标必须显式指定，未经授权不得连接生产数据库或外部运行目录。
- 涉及删除、终止进程、数据库写入、发布覆盖或远程操作时，先说明影响范围、回滚方案和验证方式；没有明确授权时只做只读检查或源码修改。

## 3. 通用主提示词

```text
你正在基于当前项目既有的 FastAPI 后端架构实现业务功能。

开始前必须：
1. 完整阅读根 AGENTS.md、docs/docs/development.md，以及修改目录最近的 AGENTS.md 和 README。
2. 检查 git status，搜索已有相似模块、配置、错误模型、测试和 SQL Mapper 用法。
3. 说明你理解的需求、边界和必要假设；不要自行发明业务字段、权限、数据库结构或接口语义。

业务目标：{业务目标}
使用场景：{用户和场景}
API 契约：{输入、输出、分页、排序、状态码；未知则写待确认}
数据规则：{字段、校验、数据库对象、PostgreSQL/Oracle要求；未知则写待确认}
权限与安全：{认证、角色、数据范围、敏感字段；未知则写待确认}
错误与边界：{业务错误、空状态、重试、并发；未知则写待确认}
验收标准：{可验证的完成条件}

实现约束：
- 保持 API -> AppState -> Repository/Service -> Database 分层；src/app/bootstrap/ 是唯一 Composition Root，不在路由中创建数据库连接。
- 使用统一错误模型和既有配置分组，不另建第二套方案。
- 同时兼容 PostgreSQL 与 Oracle；业务代码不得执行结构变更、启动种子或自动数据修复。
- 行为变化先补测试，再做最小实现；不删除测试或放宽校验制造通过。
- 本任务未明确包含外部交付项目时，不修改 Docker、安装、服务器运行文件或数据库对象；本地服务启停只能使用自带脚本。

完成前运行范围匹配的验证。最终输出：完成内容、关键决定和假设、修改文件、已运行验证、未运行验证及原因、剩余风险。
```

## 4. 场景提示词

### 4.1. 新增业务接口

```text
使用本项目的通用主提示词执行。新增接口 {模块名}，先查找现有端到端参考实现，只复用工程模式，不复制示例业务语义。

先定义请求、响应和统一错误契约并补测试；再实现 Service/Repository 数据访问（复杂查询走 SQL Mapper）；最后确认 OpenAPI 与测试一致。新版 PostgreSQL 新增对象同步独立业务修订、清单、授权与兼容范围。Oracle 保留独立 DBA 输入。

验收标准：{接口、权限、数据和测试条件}。
```

### 4.2. 评审 AI 生成代码

```text
请按根及目标目录 AGENTS 评审当前工作区改动，不先重写代码。重点检查：是否把示例值当成业务需求；是否出现重复配置、绕过统一错误模型或在路由中直连数据库；是否破坏双数据库兼容、依赖注入或 SQL Mapper 约定；是否加入自动迁移或擅自修改外部交付项目；测试是否验证真实行为。先按严重程度列出可定位问题，再给出最小修复方案。
```

### 4.3. 信息不完整的需求

```text
先不要编写业务代码。按项目契约把需求拆成：已知事实、可从代码确认的事实、必须由业务确认的问题、可以安全采用的临时假设。优先询问会改变 API、数据库、权限或调用流程的问题，不使用自造字段或通用 CRUD 填补未知内容。
```

## 5. 需求最小信息

- 谁使用、解决什么问题。
- 接口入口与调用方。
- 输入、输出、字段含义和校验。
- 数据来源及已有数据库对象。
- 权限和数据范围。
- 成功、失败和并发处理。
- 可执行的验收标准。

信息不足时可以先完成只读调查、契约草案和风险列表，但不能让未经确认的假设进入不可逆数据结构或公共 API。

## 6. AI 交付检查表

- [ ] 已读取根目录和目标目录 AGENTS。
- [ ] 复用项目既有分层、错误模型、配置分组和 SQL Mapper 约定，没有第二套实现。
- [ ] 未覆盖维护者已有改动。
- [ ] 示例值与真实业务值边界清楚。
- [ ] 未添加数据库迁移、自动建表、自动种子或启动时数据修复。
- [ ] 已使用自带脚本启停、安装、清理和发布，未绕过进程身份或安装记录校验。
- [ ] 接口契约与 OpenAPI 导出一致。
- [ ] 测试已运行，或明确说明未运行原因。
- [ ] 未在未授权情况下修改外部交付项目。
