# python-backend-template 当前状态

更新日期：2026-12-24。

## 当前实现

- 定位为纯后端源码模板：FastAPI 应用后端基座，与 react-frontend-template 组合构成完整 Web 应用，也可独立派生为业务后端服务。原全栈脚手架的前端部分已拆分，本模板不再包含任何前端内容。
- 认证按仓库根 [standards/auth-contract.md](../../../standards/auth-contract.md) 实现 `/api/auth/*` 五端点（captcha、login、me、logout、password）；保留健康检查、调度、runtime_states 运行时状态演示（仅 local 工程参考）与可观测性。
- 管理端 CRUD（用户/角色/部门/菜单接口与页面链路）已于 2026-12-23 移除；`docs/database/` 中的系统管理表结构与种子模板继续作为 DBA 输入保留，认证所需的用户、角色、权限、会话表仍由其提供。
- 服务端口 15012；包名与服务名标识为 `python-backend-template`，指标命名空间 `python_react_template` 保持为派生时需替换的模板标识；示例数据库占位名为 `python_backend_template`（指南示例带 `_local` 后缀），2026-12-24 由 `app_service_platform` 改名，配置单测同步。
- 不包含 Alembic 或自动建表；三份 `.env.<环境>` 只含可提交占位值，Windows 使用 `.venv-windows/`。
- `tests-template/` 维护模板自身契约测试（目录结构、旧标识清零、模板边界），不进入目标业务项目。

- Linux、Windows 使用 `service.sh`、`service.ps1`。生产环境使用 Linux 原生运行包或容器镜像。应用从标准环境文件和进程变量读取配置，生产拒绝模板口令，后台启动按数据库就绪判断。预检不运行调度器。

## 最近验证

- Windows 11，PowerShell 7，Python 3.13.9。新增 `DATABASE__CONNECT_TIMEOUT_SECONDS`（默认 3 秒，psycopg `connect_timeout` / oracledb `tcp_connect_timeout`），无数据库时 `/health/readiness` 约 6 秒内返回 503 而不再挂起。认证契约对齐：`/api/auth/*` 参数校验失败返回 400 `invalid_request`（其余接口仍 422），用户名或密码错误返回 401 `invalid_credentials`。`verify` 通过：控制契约 21 项、Ruff、pytest 81 项通过 18 项跳过、模板契约 6 项。对接临时 PostgreSQL 17 验证库（schema `app`）：readiness 200，captcha、login、me、logout、password 共 15 个场景与契约一致。验证库已删除。
- Windows 原生隔离副本，Python 3.13.9、uv 0.9.26。使用 `.\service.ps1 install`、`verify`、`build production`。控制器契约 21 项通过，Ruff 通过，pytest 80 项通过，18 项 Linux 及发布专项跳过，模板契约 6 项通过。index 和 wheels 模式均成功，后者收集 26 个 Linux x86_64 运行依赖包。
- WSL CentOS 10 下，Linux 控制器契约与 Compose 配置通过。独立导出 Docker 构建上下文，确认仅包含锁定元数据、必要脚本、生产默认配置、Python 源码和应用 SQL。
- Linux 隔离容器使用 Python 3.13.18、uv 0.9.26。锁定依赖离线安装后，通过 `bash service.sh verify`、index 构建与清理检查。控制器契约和 Ruff 通过，pytest 通过 91 项，当时因容器未装 Git 跳过 5 项发布专项，另有 6 项模板契约通过。
- 在禁用网络的 Linux 容器复制 Windows 生成的 wheels 产物，执行 `bash service.sh install production` 成功。确认生产预检拒绝模板口令。
- WSL CentOS 10 使用 Git 2.52.0 单独运行 7 项 Linux 发布契约，全部通过。从临时业务仓的 v1.0.0 标签生成正式 source 包（后端 index），检查发布清单、运行入口、配置与依赖锁通过。
- 后端运行镜像构建通过。从临时业务标签发布镜像归档和 Compose 目录，`prepare --load` 成功，`check` 拒绝未配置的生产环境。用断网容器验证生产预检拒绝占位凭据。关闭调度后将连接指向容器内不可达的回环端口，应用监听 0.0.0.0:15012，/health/liveness 返回 200，/health/readiness 返回 503。

## 待办与边界

认证链路已用临时 PostgreSQL 验证；生产就绪、外部认证联调、正式版本切换与回退仍待验收。多实例部署前需指定调度实例。
