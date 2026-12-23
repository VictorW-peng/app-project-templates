# Python 后端模板

FastAPI 应用后端源码模板，提供认证、业务分层、PostgreSQL/Oracle 数据访问、调度与可观测性的工程基线。既可作为完整 Web 应用中的 Python 后端基座，也可直接复制派生为独立业务系统的后端服务。

## 认证契约

认证接口实现 [应用认证契约](../standards/auth-contract.md)，统一挂在 `/api` 前缀：

| 端点 | 用途 |
| --- | --- |
| `GET /api/auth/captcha` | 登录前查询是否需要验证码（匿名） |
| `POST /api/auth/login` | 登录并返回访问令牌（匿名） |
| `GET /api/auth/me` | 获取当前用户、角色与权限（Bearer） |
| `POST /api/auth/logout` | 撤销当前令牌（Bearer） |
| `PUT /api/auth/password` | 修改当前用户密码（Bearer） |

健康检查 `/health/liveness`、`/health/readiness` 与 Prometheus 指标 `/metrics` 不挂业务前缀；`/api/demo/states` 是可替换的运行时状态演示链路，仅作 local 工程参考。

## 运行形态

- 服务端口 15012（`SERVER__PORT`）；环境只有 local、test、production。
- 配置使用 `APP__*` 双下划线格式，变量用途见 `.env.local`、`.env.test`、`.env.production` 内的中文注释，例如 `DATABASE__URL`、`APP__API_PREFIX`；标准文件只含占位值，真实凭据由运行环境注入。
- 分层固定为 `API -> AppState -> Repository/Service -> Database`，`src/app/bootstrap/` 是唯一 Composition Root。
- 不包含 Alembic 或自动建表；数据库结构与种子由 DBA 按 [docs/database/README.md](docs/database/README.md) 审核执行。
- 数据库代码遵循 [PostgreSQL 数据库使用规范 v1.1](../standards/database/postgresql-database-standard-v1.1.md) 与 [PostgreSQL 与 Oracle 数据库兼容标准](docs/standards/database-compatibility-standard.md)。

## 脚本

| 操作 | Linux | Windows |
| --- | --- | --- |
| 安装依赖 | `bash ./install.sh` | [windows/install.ps1](windows/install.ps1) |
| 启动/停止 | `bash ./start.sh local`、`bash ./stop.sh` | [windows/start.ps1](windows/start.ps1)、[windows/stop.ps1](windows/stop.ps1) |
| 完整验证 | `bash ./verify.sh` | [windows/verify.ps1](windows/verify.ps1) |
| 构建/发布/清理 | `bash ./build.sh`、`bash ./publish.sh`、`bash ./clean.sh` | 同名入口见 [windows/README.md](windows/README.md) |

Windows 虚拟环境为 `.venv-windows/`，Linux 为 `.venv/`；依赖版本以 `uv.lock` 为唯一事实，发布目标必须显式指定。

## 文档

架构、配置、HTTP 契约、运行与构建细节见 [docs/README.md](docs/README.md)；业务开发与提示词见 [docs/docs/development.md](docs/docs/development.md)；当前状态见 [docs/docs/STATUS.md](docs/docs/STATUS.md)；协作规则见 [AGENTS.md](AGENTS.md)。仅维护或派生模板时阅读 [docs/docs/template-initialization.md](docs/docs/template-initialization.md)。
