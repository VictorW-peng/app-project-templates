# Python 后端模板

FastAPI 应用后端源码模板，提供认证、业务分层、PostgreSQL/Oracle 数据访问、调度与可观测性的工程基线。既可作为完整 Web 应用中的 Python 后端基座，也可直接复制派生为独立业务系统的后端服务。

## 认证契约

认证接口实现 [应用认证契约](../standards/auth-contract.md)，统一挂在 `/api` 前缀：

| 端点 | 用途 |
| --- | --- |
| `POST /api/auth/login` | 匿名登录，JSON 仅含 `username` 和 `password`。网页设置 HttpOnly Cookie，API 返回 Bearer |
| `GET /api/auth/me` | 复核成员及授权，返回当前用户与剩余秒数 |
| `POST /api/auth/logout` | 撤销本次登录，网页同时清除 Cookie |
| `PUT /api/auth/password` | 校验旧密码并修改当前用户密码 |

独立 React 应用使用同源网页会话。默认固定 72 小时，恢复不续期。另有九项成员和角色管理操作及只读产线工装台账。首次使用由部署方按[首次启动与数据库交付](docs/startup.md)指定首管，配置来源和前端代理后按[使用指南](docs/guide.md)联验。

[助手复核](docs/guide.md#按需接入助手)默认关闭。启用后仍由本后端维护唯一登录，内部服务按原登录和当前权限复核，公开接口不变。

健康检查 `/health/liveness`、`/health/readiness` 与 Prometheus 指标 `/metrics` 不挂业务前缀；`/api/demo/states` 是可替换的运行时状态演示链路，仅作 local 工程参考。

## 运行形态

- 服务端口 15012（`SERVER_PORT`）；环境只有 local、test、production。
- 配置随 `startup.json` 声明。开发可复制 `.env.example` 到 `.env.local`。命令与进程 `APP_ENV` 必须一致。显式进程值优先，其次为组件当前环境文件、声明中的安全默认。生产只读显式指定的 `APP_ENV_FILE` 或纯进程注入。UTF-8 文件使用逐行字面量赋值，保留特殊字符，重复键、未闭合引号和文件内选择器会阻断启动。私有文件不得提交或打包。
- 分层固定为 `API -> AppState -> Repository/Service -> Database`，`src/app/bootstrap/` 是唯一 Composition Root。
- 不包含 Alembic 或自动建表；数据库结构与种子由 DBA 按 [docs/database/README.md](docs/database/README.md) 审核执行。
- 数据库代码遵循 [PostgreSQL 数据库使用规范 v1.1](../standards/database/postgresql-database-standard-v1.1.md) 与 [PostgreSQL 与 Oracle 数据库兼容标准](docs/standards/database-compatibility-standard.md)。

## 安装与运行

Linux 使用 Python 3.13 和 uv，Windows 先读 [PowerShell 指南](scripts/windows/README.md)。安装、验证、构建分别执行，启动前注入获准使用的数据库配置。

| 操作 | Linux | Windows |
| --- | --- | --- |
| 安装依赖 | `bash service.sh install` | `.\service.ps1 install` |
| 前台运行 | `bash service.sh run local` | `.\service.ps1 run local` |
| 启动与停止 | `bash service.sh start test`、`bash service.sh stop` | `.\service.ps1 start test`、`.\service.ps1 stop` |
| 验证 | `bash service.sh verify` | `.\service.ps1 verify` |
| 构建 | `bash service.sh build production` | `.\service.ps1 build production` |

本地镜像执行 `docker build -t python-backend:local .`，不需要预先打包。注入 数据库分字段配置 后使用 `docker compose --env-file /dev/null up -d --build`。容器内监听 0.0.0.0:15012，宿主默认仅映射回环。Linux 原生运行、依赖模式和调度归属见 [使用指南](docs/guide.md)。正式发布与回退见 [交付说明](docs/delivery.md)。

## 文档

架构、配置、HTTP 契约、运行与构建细节见 [docs/README.md](docs/README.md)；业务开发与提示词见 [docs/docs/development.md](docs/docs/development.md)；当前状态见 [docs/docs/STATUS.md](docs/docs/STATUS.md)；协作规则见 [AGENTS.md](AGENTS.md)。仅维护或派生模板时阅读 [docs/docs/template-initialization.md](docs/docs/template-initialization.md)。
