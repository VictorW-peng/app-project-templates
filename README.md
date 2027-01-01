# 应用项目代码模板

本仓库提供五套可独立构建、独立部署的工程模板，覆盖可插拔前端基座、两套应用后端与两套独立服务，也可由外部项目按需组合编排。

跨项目通用的编码、数据库、[认证契约](standards/auth-contract.md)、[Agent 访问契约](standards/agent-access-v1.md)与设计模板集中在 [standards/](standards/README.md)；前端与 UI 规范随前端基座分发，位于 `react-frontend-template/docs/standards/`。

## 模板总览与默认端口

| 工程 | 定位 | 默认端口 | 入口文档 |
| --- | --- | --- | --- |
| `react-frontend-template/` | 可插拔前端基座：内置认证壳、Agentic UI 设计系统与模块接入机制 | `15010` | [工程说明](react-frontend-template/README.md)、[模块契约](react-frontend-template/docs/module-contract.md) |
| `java-backend-template/` | Spring Boot 应用后端：认证基座 + `app-business` 业务模块（PostgreSQL） | `15011` | [工程说明](java-backend-template/README.md)、[文档入口](java-backend-template/docs/README.md) |
| `python-backend-template/` | FastAPI 应用后端：认证基座 + 分层业务模板（SQLAlchemy） | `15012` | [工程说明](python-backend-template/README.md)、[文档入口](python-backend-template/docs/README.md) |
| `java-service-template/` | 独立 Spring Boot HTTP 服务，无前端与平台认证依赖 | `15013` | [工程说明](java-service-template/README.md)、[文档入口](java-service-template/docs/README.md) |
| `python-service-template/` | 独立 Python HTTP 服务或 CLI 模板，无前端依赖 | `15014` | [工程说明](python-service-template/README.md)、[文档入口](python-service-template/docs/README.md) |

## 目录结构与组合方式

```text
app-project-templates/
├── standards/                   跨项目通用规范、认证与服务间契约、设计模板
├── react-frontend-template/     可插拔前端基座：src/、docs/、tests/
├── java-backend-template/       Java 应用后端：多模块 Maven、docs/
├── python-backend-template/     Python 应用后端：src/app/、docs/
├── java-service-template/       独立 Java 服务：src/、docs/
└── python-service-template/     独立 Python HTTP / CLI 服务：src/、docs/
```

五套模板相互独立，各工程的详细使用指南、派生步骤、专项规范与当前状态都在各自的 `docs/` 目录维护。派生业务项目时按实际形态选择组合：

- **完整 Web 应用**（含登录与业务数据）：`react-frontend-template` + `java-backend-template`（或 `python-backend-template`）。
- **AI 智能体能力**：前端对话界面作为可插拔模块挂载进 `react-frontend-template`，后端服务独立部署并通过受保护的服务间契约复核会话与权限。
- **旁挂算法、接口或后台处理服务**：选用对应语言的 `java-service-template` 或 `python-service-template`。

复制模板派生新项目时，保留源码、工具链与锁文件、Windows/Linux 入口脚本、容器与部署模板、`template.json`、`startup.json` 及 `.env.example`，按各工程的初始化与交付指南改写项目身份并创建业务 `application.json`。

## 本机准备与原生命令

所有工程提供统一的原生入口脚本：Windows 使用 `.\service.ps1`，Linux 使用 `bash service.sh`（支持 `local`、`test`、`production` 三套环境；Windows 原生运行支持 `local` 和 `test`，详见各工程 `scripts/windows/README.md`）。

| 操作 | Windows | Linux |
| --- | --- | --- |
| 首次准备配置和依赖 | `.\service.ps1 setup local` | `bash service.sh setup local` |
| 拉取后同步配置和依赖 | `.\service.ps1 update local` | `bash service.sh update local` |
| 安装依赖、完整验证 | `.\service.ps1 install`、`.\service.ps1 verify` | `bash service.sh install`、`bash service.sh verify` |
| 前台运行（Ctrl+C 停服） | `.\service.ps1 run local` | `bash service.sh run local` |
| 后台启动 | `.\service.ps1 start local` | `bash service.sh start local` |
| 查看状态、跟随日志 | `.\service.ps1 status`、`.\service.ps1 logs` | `bash service.sh status`、`bash service.sh logs` |
| 重启、停止 | `.\service.ps1 restart local`、`.\service.ps1 stop` | `bash service.sh restart local`、`bash service.sh stop` |
| 构建交付物、清理缓存 | `.\service.ps1 build production`、`.\service.ps1 clean` | `bash service.sh build production`、`bash service.sh clean` |

**本机快速上手要点：**

- 首次配置本机需要 Git、Python 3.13 以及所选模板对应的开发工具链（Node.js / JDK & Maven / uv）。
- 在单个模板目录执行 `setup local`。向导按 `startup.json` 和已有私有配置生成或补齐 Git 忽略的 `.env.local`、`.env.test`、`.env.production` 并安装依赖，不连接数据库或启动服务。`.env.example` 仅供人工参考，向导不读取它。拉取新代码后可执行 `update local` 补齐新增项并按需同步依赖。
- 已由初始化器装配的多组件项目，请从业务仓库根目录使用 `scripts/dev.ps1` 或 `scripts/dev.sh` 统一启停。
- 环境配置按“进程显式注入 > 当前环境私有文件（或显式 `APP_ENV_FILE`）> `startup.json` 安全默认值”的优先级生效；生产环境仅接受进程注入或显式指定的 `APP_ENV_FILE`，私有配置文件严禁提交或打入交付包。
- Windows 运行状态存放在 `.runtime/windows/`、Python 虚拟环境默认 `.venv-windows/`，与 Linux 的 `.runtime/` 和 `.venv/` 各自独立维护。

## 从源码构建 Docker 镜像

进入任一工程目录，只要本机具备 Docker 与对应依赖源访问能力，即可直接从当前源码构建镜像，无需在宿主机预装开发工具链或提前生成 JAR、`dist/` 及离线包：

```bash
cd java-service-template
docker build -t example:local .
```

如需同时构建并启动本地容器实例，可在工程目录使用 `docker compose up -d --build`，配合 `docker compose ps`、`docker compose logs -f` 与 `docker compose down` 管理生命周期。应用后端启动前需按对应工程文档准备好数据库等外部依赖。

## 发布与迁移

本地 `build` 直接基于当前工作区源码构建（含未提交改动），不要求 Git 标签。正式交付需在 Linux 下的业务工程目录运行 `python3 scripts/release.py`，由脚本校验检出的业务 Git 标签、干净工作区、`application.json` 与 `template.json`。原生交付包与容器镜像可基于同一业务版本分别发布，生产 Compose 仅运行已发布的版本化镜像。

| 工程 | 原生交付物 | 发布说明 |
| --- | --- | --- |
| React 前端基座 | 静态资源、集成清单与 Nginx 站点配置 | [前端交付说明](react-frontend-template/docs/delivery.md) |
| Java 应用后端 | Spring Boot 可执行 JAR 与运行配置 | [Java 后端交付说明](java-backend-template/docs/delivery.md) |
| Python 应用后端 | 锁定源码及离线 wheels 或依赖清单 | [Python 后端交付说明](python-backend-template/docs/delivery.md) |
| Java 独立服务 | Spring Boot 可执行 JAR 与运行配置 | [Java 服务交付说明](java-service-template/docs/delivery.md) |
| Python 独立服务 | HTTP 或 CLI 源码及锁文件 | [Python 服务交付说明](python-service-template/docs/delivery.md) |
