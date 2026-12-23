# AI 业务开发指南

本文随源码进入实际业务项目，帮助 AI coding agent 在既有架构内持续开发。项目初始化后，应结合真实业务更新本文中的项目事实和提示词占位项，但保留工具使用、实现约束和交付检查。

## 1. 开始工作的读取顺序

1. 阅读根 `AGENTS.md`。
2. 阅读目标目录最近的 `AGENTS.md`。
3. 阅读目标项目 README 和 AGENTS 引用的标准。
4. 搜索相似模块、测试、配置和 OpenAPI 生成方式。
5. 检查 Git 现有改动，避免覆盖维护者内容。

代码和测试决定当前行为；README 解释使用方式；AGENTS 和标准约束修改方式。发现冲突时，先指出冲突并按最近的代码、测试及更高层 AGENTS 修复。

## 2. AI 可使用的项目工具

### 2.1. 前端设计与业务模块

- 设计前填写 `standards/templates/frontend/ai-ui-design-brief.md`。
- 从 `frontend/src/modules/reference-examples/README.md` 选择完整交互参考，只复用工程模式。
- 使用显式业务契约生成模块：

```bash
cd frontend
npm run generate:module -- --contract ./path/to/module-contract.json
```

### 2.2. Ant Design CLI

项目固定 `@ant-design/cli` 6.5.4，并以组件库 Ant Design 6.3.6 为查询目标。CLI 可查询组件 API、官方示例、Token、语义结构和版本差异，并检查项目用法：

```bash
cd frontend
npm run antd:query -- list
npm run antd:query -- --help
npm run antd:query -- info Table
npm run antd:query -- doc Form
npm run antd:query -- demo Table
npm run antd:query -- token Button
npm run antd:query -- semantic Table
npm run antd:query -- changelog 6.0.0 6.3.6 Table
npm run antd:doctor
npm run antd:usage
npm run antd:lint
```

AI 遇到不确定的组件 API 时先运行 `npm run antd:query -- --help` 发现当前 CLI 能力，不凭记忆使用旧版本写法。查询命令通过 npm script 调用项目本地 CLI，不依赖全局安装。`migrate` 只在任务明确包含 Ant Design 升级时使用；`mcp` 只在 AI 宿主明确支持并要求接入时启动。CLI 不理解业务契约，不能替代项目模块生成器、权限、错误模型和测试。

### 2.3. OpenAPI 契约

后端 OpenAPI 是唯一事实源：

```bash
cd frontend
npm run api:check
npm run api:sync
```

生成目录 `frontend/src/generated/api/` 不手工修改。后端契约变化后先导出真实 OpenAPI，再同步类型和前端实现。

### 2.4. 开发风险控制

- 应用启动、安装、构建、发布和健康检查不得自动建库、建 schema、建表、改表、执行迁移、写入种子或清理/修复业务数据。数据库结构和初始化数据由 DBA/数据库变更流程执行，输入脚本见 `backend/docs/database/`。
- 本地服务必须使用目录自带脚本：前端 `bash ./start.sh local` / `bash ./stop.sh`，后端 `bash ./start.sh local` / `bash ./stop.sh`。禁止直接用 `uvicorn`、`npm run dev`、`kill`、`pkill` 或 `killall` 管理项目服务；Playwright 等测试工具临时拉起的隔离子进程属于例外。
- 依赖安装、清理、构建和发布必须使用 `install.sh`、`clean.sh`、`build.sh`、`publish.sh`，不得绕过锁文件摘要校验。发布目标必须显式指定，未经授权不得连接 134、生产数据库或外部运行目录。
- 涉及删除、终止进程、数据库写入、发布覆盖或远程操作时，先说明影响范围、回滚方案和验证方式；没有明确授权时只做只读检查或源码修改。

### 2.5. 验证工具

```bash
cd frontend
npm run lint
npm run lint:styles
npm run antd:lint
npm test
npm run build

cd ../backend
bash ./verify.sh
```

路由、runtime、iframe 或适配器变化时继续运行前端 E2E。脚本变化增加 Bash 语法和临时目录契约验证。

## 3. 通用主提示词

```text
你正在基于当前项目既有的 React + FastAPI 架构实现业务功能。

开始前必须：
1. 完整阅读根 AGENTS.md、docs/development.md，以及修改目录最近的 AGENTS.md 和 README。
2. 检查 git status，搜索已有相似模块、配置、错误模型、测试和 OpenAPI 同步方式。
3. 说明你理解的需求、边界和必要假设；不要自行发明业务字段、权限、数据库结构或接口语义。

业务目标：{业务目标}
用户与使用场景：{用户和场景}
API 契约：{输入、输出、分页、排序、状态码；未知则写待确认}
数据规则：{字段、校验、数据库对象、PostgreSQL/Oracle要求；未知则写待确认}
权限与安全：{认证、角色、数据范围、敏感字段；未知则写待确认}
UI 与交互：{页面、状态、响应式、可访问性、设计偏好；未知则写待确认}
错误与边界：{业务错误、空状态、加载、重试、并发；未知则写待确认}
验收标准：{可验证的完成条件}

实现约束：
- 保持现有目录、配置、统一错误模型和依赖注入架构，不另建第二套方案。
- 前端业务放在 frontend/src/modules/<feature>/，遵守项目 UI 标准，复用 Ant Design 和项目 token。
- 后端保持 API -> AppState -> Repository/Service -> Database；bootstrap 是唯一 Composition Root。
- 前后端接口以 FastAPI OpenAPI 为事实源，契约变化后同步前端生成类型。
- 同时兼容 PostgreSQL 与 Oracle；不要加入自动建表、启动迁移、启动种子或数据库修复逻辑。
- 参考代码只能作为工程结构参考，不能当成真实业务要求。
- 本任务未明确包含外部交付项目时，不修改 Docker、安装、服务器运行文件或数据库对象；本地服务启停只能使用自带脚本。
- 行为变化先补测试，再做最小实现；不删除测试或放宽校验制造通过。

完成前运行范围匹配的验证。最终输出：完成内容、关键决定和假设、修改文件、
已运行验证、未运行验证及原因、剩余风险。
```

## 4. 场景提示词

### 4.1. 新增完整业务模块

```text
使用本项目的通用主提示词执行。新增模块 {模块名}，先查找现有端到端参考模块，只复用工程模式，不复制参考业务语义。

先定义后端请求、响应、统一错误和数据库访问契约并补测试；然后导出 OpenAPI、同步前端类型；最后实现前端页面和全部加载、空、错误、权限及成功状态。数据库结构由外部流程提供，不生成迁移。

验收标准：{接口、页面、权限、数据和测试条件}。
```

### 4.2. 只开发前端页面

```text
只修改 frontend/。实现 {页面/功能}，接口契约是 {契约或现有接口路径}。

阅读前端 AGENTS 和 UI 标准；先填写设计简报并查询最接近的参考模块。优先使用生成的 OpenAPI 类型、runtime hook、Ant Design CLI、组件和项目 token。不要写散乱内联样式，不硬编码品牌色、接口地址、认证数据或宿主环境。覆盖加载、空数据、错误、无权限、禁用和成功反馈，并补交互测试。
```

### 4.3. 只开发后端接口

```text
只修改 backend/。实现 {接口/能力}。

先明确请求响应、业务错误、权限、事务边界和 PostgreSQL/Oracle 差异。保持 API -> AppState -> Repository/Service -> Database，不在路由中创建数据库连接，不加入自动迁移。补单元和必要集成测试，更新 OpenAPI；如果影响前端，明确同步前端类型。
```

### 4.4. 评审 AI 生成代码

```text
请按根及目标目录 AGENTS 评审当前工作区改动，不先重写代码。重点检查：是否把参考值当成业务需求；是否出现重复配置、手写接口类型、散乱样式或绕过统一错误；是否破坏双数据库兼容、依赖注入或 runtime 配置；是否加入自动迁移或擅自修改外部交付项目；测试是否验证真实行为。先按严重程度列出可定位问题，再给出最小修复方案。
```

### 4.5. 信息不完整的需求

```text
先不要编写业务代码。按项目契约把需求拆成：已知事实、可从代码确认的事实、必须由业务确认的问题、可以安全采用的临时假设。优先询问会改变 API、数据库、权限或用户流程的问题，不使用自造字段和通用 CRUD 填补未知内容。
```

## 5. 需求最小信息

- 谁使用、解决什么问题。
- 页面或接口入口。
- 输入、输出、字段含义和校验。
- 数据来源及已有数据库对象。
- 权限和数据范围。
- 成功、失败、空数据和并发处理。
- UI 参考或允许 AI 自主设计的范围。
- 可执行的验收标准。

信息不足时可以先完成只读调查、契约草案和风险列表，但不能让未经确认的假设进入不可逆数据结构或公共 API。

## 6. AI 交付检查表

- [ ] 已读取根目录和目标目录 AGENTS。
- [ ] 已使用项目提供的 CLI、生成器、参考模块和契约工具，而不是凭记忆另建方案。
- [ ] 未覆盖维护者已有改动。
- [ ] 参考值与真实业务值边界清楚。
- [ ] 配置、错误、认证和 API 类型没有第二套实现。
- [ ] 前端覆盖完整交互状态并遵循样式标准。
- [ ] 后端保持分层和双数据库兼容。
- [ ] 未添加数据库迁移、自动建表、自动种子或启动时数据修复。
- [ ] 已使用自带脚本启停、安装、清理和发布，未绕过进程身份或锁摘要校验。
- [ ] OpenAPI 与前端生成类型一致。
- [ ] 测试和构建已运行，或明确说明未运行原因。
- [ ] 未在未授权情况下修改外部交付项目。
