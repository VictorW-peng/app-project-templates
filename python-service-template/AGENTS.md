# 独立 Python 服务协作规则

Windows 使用 [PowerShell 入口](scripts/windows/README.md) `.\service.ps1`，Linux 使用 `bash service.sh`；Windows 默认 `.venv-windows/`，保留 SERVICE_VENV 显式覆盖，进程记录在 `.runtime/windows/`。

维护仓库内同时遵循上级规则；复制为独立项目后本文件作为项目根契约，派生业务时按目标事实改写。

Python 通用写法采用[Python 通用开发规范](../standards/python/python-development-standard.md)；HTTP/CLI 装配、选配与错误契约按本项目开发指南执行。

- 初始化项目先读 [初始化指南](docs/initialization.md)，确认 HTTP 服务或 CLI/批处理、认证归属、API 路径及外部依赖；只询问未决项，记录到 [能力选择](docs/feature-selection.md)。
- 开发功能先读 [开发指南](docs/development.md)，正式业务先填写 [功能设计模板](../standards/templates/service-feature-design.md)。修改前检查 git status、已有接口和测试，保留未提交工作。
- `src/service_app/config.py` 统一验证配置；HTTP 装配在 `application.py`，命令行入口在 `__main__.py`。业务按实际领域放入 `modules/<domain>/`，不预建空层或通用 CRUD。
- Python 3.13；仅 local、test、production。HTTP 业务前缀 `/api`；健康 `/health`。HTTP extra 与 CLI 依赖分开，配置和业务不依赖 React、若依或 MCP。
- 数据库、Redis、调度、认证目前未接入。增加时先明确选配与设计；数据库使用 SQLAlchemy 分层，结构和种子交 DBA，应用、脚本和默认测试不得执行 DDL、迁移或初始化。
- 凭据仅运行环境注入；环境模板按中文主题分段，逐项注明用途、单位、默认策略及敏感性。API 错误保留 HTTP 状态并返回稳定 errorCode，日志不含参数、请求正文、Token 或连接串。
- 安装、验证、构建使用 `bash service.sh install`、`bash service.sh verify`、`bash service.sh build`；人工 HTTP 启停使用 `bash service.sh start local`、`bash service.sh restart local`、`bash service.sh stop`，保留 PID、启动时间、目录和进程标记核验。
- 依赖只通过 pyproject.toml、uv.lock、uv.toml 维护；有依赖变更才显式更新锁并重新安装。不改全局源，不跨系统复制虚拟环境；Linux 原生目录或 SERVICE_VENV 可用于 WSL。
- 行为变化执行 `bash service.sh verify`；接口变化检查路径、请求、响应和真实 OpenAPI。生产参考接口不注册；新增正式接口前落实权限，不能将本地示例当生产业务。
- 实质进展更新 [状态](docs/STATUS.md)，区分静态检查、自动化、真实依赖和目标验收。外部发布和服务器操作须有对应授权。

清理使用 `bash service.sh clean`：仅删除构建产物和检查缓存，保留 `.env`、虚拟环境、运行日志和 PID 诊断；存在 PID 记录时先调用 `bash service.sh stop`。清理脚本拒绝符号链接和越界目标。

跨项目通用要求可查阅 [公共规范库](../standards/README.md)；本项目自己的初始化、框架/业务规范和契约测试仍由本项目维护。

## 项目环境 v2

配置变更同步维护 `startup.json` 的框架或业务输入、中文 `.env.example` 与回归测试。只提交样例，忽略三套私有环境文件、`.startup/` 和运行状态。命令或进程选择 `APP_ENV`，外部文件仅由本组件进程指定 `APP_ENV_FILE`。进程显式值优先，随后为选定文件和声明安全默认。禁止向构建、日志、浏览器和交付包传入私有配置。
