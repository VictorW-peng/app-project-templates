# AGENTS.md

Windows 原生操作按 [Windows 入口](windows/README.md) 使用本目录 `windows/*.ps1`；Linux 沿用下文 `.sh`。默认环境 `.venv-windows/`，进程记录 `.runtime/windows/`；Windows 构建的离线 wheels 仍以 Linux x86_64 / CPython 3.13 为目标。

本文件适用于 `backend/`，继承本套 [`AGENTS.md`](../AGENTS.md) 与源码根规则。
涉及数据库的任何修改，必须先完整阅读
[`PostgreSQL 数据库使用规范 v1.1`](../../standards/database/postgresql-database-standard-v1.1.md)
和
[`PostgreSQL 与 Oracle 数据库兼容标准`](docs/standards/database-compatibility-standard.md)。

## 1. 范围与事实来源

`src/`、环境文件和本目录 Shell 脚本决定当前行为。`dist/`、
`.venv/`、`.runtime/` 和外部发布目标中的 `backend/` 是生成层，不在其中修复问题。
后端使用 `local`、`test`、`production` 三套环境；标准 .env 文件可提交，真实凭据由进程或目标运行环境注入。

## 2. 架构边界

- `bootstrap/` 是唯一 Composition Root，负责创建和连接共享资源。
- `api/` 处理 HTTP 协议和 schema，不创建 Engine 或 Session。
- `repositories/` 处理持久化，不依赖 FastAPI 请求对象。
- 需要跨 Repository 事务、外部调用或业务编排时才新增 Service。
- Engine 应用级创建一次，Session 短生命周期使用，关闭时统一 dispose。
- 不预建通用 BaseCRUD、空 Service、DTO、Gateway 或第二套配置体系。

## 3. 配置与安全

- 通用配置只包含 `app`、`server`、`database`、`scheduler`、`observability`。
- 业务 API 使用 `APP__API_PREFIX`；健康、指标和内部路由不挂业务前缀。
- 业务配置在业务模块边界定义和校验，不塞入通用 `Settings`。
- 环境文件只保存非敏感默认值或占位值；日志不得输出密码、Token、完整
  授权头、数据库 URL 或敏感请求体。
- `APP__STATIC_DIR` 是外部运行环境注入的可选项，不要让源码脚本或本地启动默认依赖前端产物。

## 4. 数据库和 API 规则

- 本仓库不包含 Alembic、数据库迁移目录或迁移执行脚本。
- 数据库结构和初始化数据由外部 DBA/SQL 交付流程管理；应用启动、安装、构建、发布和容器安装不得创建 schema、表、索引、约束、种子或修改数据库结构/数据。
- `docs/database/` 只保存 DBA 变更输入和种子模板，不得从 bootstrap、生命周期钩子或 Shell 脚本自动调用。业务 API 的数据写入必须由明确授权的请求触发，并显式事务提交。
- HTTP schema 不直接暴露 ORM 对象，也不允许客户端写入审计字段。
- OpenAPI 只通过 `scripts/export_openapi.py` 从真实 Composition Root 导出；前端
  `openapi/` 和 `src/generated/api/` 是生成契约，不手工修改。
- 列表查询有明确上限，排序条件使用白名单，SQL 必须参数化。
- 写入路径显式提交，异常时显式回滚，已知冲突映射为稳定的应用错误。
- `/api/demo/states` 是可替换参考。引入真实业务时，整体替换 schema、router、
  Repository、ORM、装配和测试，不留下半套 demo 命名。

## 5. Shell 脚本契约

- `install.sh` 只根据已提交的 `uv.lock` 导出带哈希的依赖并使用当前机器配置的依赖源安装。
- `start.sh` 只启动 `local`、`test`，并且在依赖摘要不匹配时拒绝启动。
- `stop.sh` 必须验证 PID、进程标记和目录，不误停其他进程。
- 本地人工启停只能通过 `bash ./start.sh local` 或 `bash ./start.sh test` 和 `bash ./stop.sh`；禁止直接使用 `uvicorn`、`kill`、`pkill` 或 `killall` 管理本目录服务。生产服务由外部交付项目的服务管理器负责。
- `verify.sh` 校验 `pyproject.toml` 与 `uv.lock` 的直接依赖元数据及安装摘要；不因镜像仓库 URL 不同改写锁文件。
- `build.sh` 读取 `build.env`，生成包含 SHA256 清单的 `dist/`。
- `publish.sh` 验证产物后使用暂存、备份、切换发布到显式指定的绝对 `DEPLOY_ROOT/backend`。
- `clean.sh` 删除依赖、运行、构建和检查产物，不删除发布目录。

## 6. 修改顺序

1. 明确 API、数据、错误、配置和事务边界。
2. 为行为变化补充相应层级的测试。
3. 按 ORM、Repository/Service、API/schema、`bootstrap/` 顺序实现。
4. 联动环境文件、构建发布脚本和文档；只有任务明确包含外部交付项目时才修改其配置。
5. 执行范围匹配的验证，并通过 `clean.sh` 清理临时产物。

## 7. 完成前验证

```bash
cd backend
bash ./verify.sh
```

数据库结构变更不在本仓库实施；构建或发布脚本变化需增加 Bash 语法检查、production
构建和一次显式指定目标的临时目录发布。文档变化需要检查仓库链接和旧目录引用。
