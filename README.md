# 应用项目代码模板

一个可插拔前端基座、两套应用后端模板和两套独立服务模板。各程序在自己的目录构建，支持独立生产部署，也可由外部项目组合编排。

通用规范集中在 [standards/](standards/README.md)（Java/Python 编码、数据库通则、[认证契约](standards/auth-contract.md)、设计模板）；前端规范随前端基座自带（react-frontend-template/docs/standards/）。

| 工程 | 定位 | 入口 |
| --- | --- | --- |
| react-frontend-template/ | 可插拔前端基座：基座层沉淀 + 模块接入 | [工程说明](react-frontend-template/README.md)、[模块契约](react-frontend-template/docs/module-contract.md) |
| java-backend-template/ | Spring Boot 应用后端：认证 + 业务基础（PostgreSQL） | [工程说明](java-backend-template/README.md)、[文档](java-backend-template/docs/README.md) |
| python-backend-template/ | FastAPI 应用后端：认证 + 业务基础（SQLAlchemy） | [工程说明](python-backend-template/README.md)、[文档](python-backend-template/docs/README.md) |
| java-service-template/ | 独立 Spring Boot 服务，无前端与认证 | [工程说明](java-service-template/README.md)、[文档](java-service-template/docs/README.md) |
| python-service-template/ | 独立 Python HTTP 或 CLI 项目，无前端 | [工程说明](python-service-template/README.md)、[文档](python-service-template/docs/README.md) |

## 端口分配

| 程序 | 默认端口 |
| --- | --- |
| react-frontend-template（开发服务器和生产站点） | 15010 |
| java-backend-template | 15011 |
| python-backend-template | 15012 |
| java-service-template | 15013 |
| python-service-template | 15014 |

## 使用方式

```text
app-project-templates/
  standards/                   跨项目通用规范、认证契约与设计模板
  react-frontend-template/     前端基座：src/、docs/、tests/
  java-backend-template/       Java 应用后端：多模块 Maven、docs/
  python-backend-template/     Python 应用后端：src/app、docs/
  java-service-template/       独立 Java 服务：src/、docs/
  python-service-template/     独立 Python 服务或 CLI：src/、docs/
```

按上表进入所选工程；使用、派生、项目专项规范和当前状态都在各工程自己的 docs/ 中维护。完整 Web 项目由前端基座 + 一个应用后端组成（agent 等能力模块挂载进前端基座，后端信任基座身份）；只提供接口或后台处理时选择独立服务。

## 派生规则

五套模板分别独立使用。按本套初始化指南直接复制源码、开发工具、测试、锁文件、Windows/Linux 脚本、容器和部署文件、template.json 及`startup.json` 与 `.env.example`，派生业务项目后创建 application.json；项目名称和能力选择按实际业务改写。

- 需要登录与业务数据的应用 → `react-frontend-template + java-backend-template` 或 `+ python-backend-template`；
- agent 等 AI 能力模块挂载进前端基座，其服务作为独立服务模板部署；
- 旁挂算法或工具服务 → 对应语言的 service 模板。

README 负责使用入口，AGENTS 定义就近执行规则，开发指南定义架构、接口、数据与完成标准。新项目验收从实际结果开始记录。

## 从源码构建 Docker 镜像

进入任一工程目录，具备 Docker、Linux 容器构建环境及依赖源访问能力即可构建。无需在宿主预装该程序的开发工具链，也无需提前生成 JAR、dist 或离线依赖包。

```bash
cd java-service-template
docker build -t example:local .
```

需要同时构建和启动时，改用该工程的 `docker compose up -d --build`，用 `docker compose ps`、`docker compose logs -f`、`docker compose down` 管理本地实例。应用后端启动需要另行准备数据库等依赖，详见各工程指南。

## 原生命令

| 操作 | Windows | Linux |
| --- | --- | --- |
| 准备本机配置和依赖 | `.\service.ps1 setup local` | `bash service.sh setup local` |
| 同步配置和依赖 | `.\service.ps1 update local` | `bash service.sh update local` |
| 安装、验证 | `.\service.ps1 install`、`.\service.ps1 verify` | `bash service.sh install`、`bash service.sh verify` |
| 前台开发 | `.\service.ps1 run local` | `bash service.sh run local` |
| 后台开发 | `.\service.ps1 start local` | `bash service.sh start local` |
| 状态、日志 | `.\service.ps1 status`、`.\service.ps1 logs` | `bash service.sh status`、`bash service.sh logs` |
| 重启、停止 | `.\service.ps1 restart local`、`.\service.ps1 stop` | `bash service.sh restart local`、`bash service.sh stop` |
| 构建、清理 | `.\service.ps1 build production`、`.\service.ps1 clean` | `bash service.sh build production`、`bash service.sh clean` |

前台运行时 Ctrl+C 停服，跟随日志时 Ctrl+C 只退出查看。Windows 原生运行支持 local 和 test，详见各工程 scripts/windows/README.md。Linux 还支持 production 启停、预检与可选的 systemd 托管。Windows 运行状态位于 .runtime/windows/，Python 环境为 .venv-windows/，与 Linux 独立维护。

独立检出后，在所选模板目录执行上表的后台开发命令。首次配置需安装 Python 3.13 和所选工程的工具链。首次启动按 `startup.json` 和公开样例生成三套由 Git 忽略的私有配置，并按锁安装依赖。仅准备 IDE 时用 `setup local`。拉取新代码后用 `update local` 补齐缺项，保留手工配置，不启动服务。生成的组合工程从项目根目录使用 `scripts/dev.ps1` 或 `scripts/dev.sh`。

命令与进程 `APP_ENV` 必须一致。显式进程值优先，其次为组件当前环境文件、声明中的安全默认。生产只读显式指定的 `APP_ENV_FILE` 或纯进程注入。UTF-8 文件使用逐行字面量赋值，保留特殊字符，重复键、未闭合引号和文件内选择器会阻断启动。私有文件不得提交或打包。构建不会替代验证，应用首次准备和冷启动遵循对应后端启动指南的数据库核准与迁移约定。

## 发布与迁移

本地构建使用命令执行时的源码，包括尚未提交的修改，不要求 Git 标签。正式交付在 Linux 业务工程目录使用 `python3 scripts/release.py`，校验检出的业务标签、干净工作区、application.json 和 template.json。原生包与镜像可从同一业务版本分别发布。生产 Compose 只运行已发布镜像。

| 工程 | 原生交付物 | 发布说明 |
| --- | --- | --- |
| React | 静态资源、集成清单与 Nginx 站点配置 | [前端](react-frontend-template/docs/delivery.md) |
| Java 应用后端 | Spring Boot JAR | [Java 后端](java-backend-template/docs/delivery.md) |
| Python 应用后端 | 锁定的源码和离线 wheels 或依赖清单 | [Python 后端](python-backend-template/docs/delivery.md) |
| Java 独立服务 | Spring Boot JAR | [Java 服务](java-service-template/docs/delivery.md) |
| Python 独立服务 | HTTP 或 CLI 源码及锁文件 | [Python 服务](python-service-template/docs/delivery.md) |

**一次性切换。** 升级前在旧版本中先安全停服。旧的各操作 .sh 和 windows/*.ps1 不提供兼容入口，请按上表迁移。两个 Python 模板升级后须在各自环境重新运行一次 `install`，记录当前依赖输入。前端和 Python 后端移除 publish.sh，原来依赖 DEPLOY_ROOT 的流水线改为接收版本化原生包或镜像及 Compose 目录。现有外部目录由部署方保留和管理。升级失败时用上一版本的代码、配置和部署文件恢复。
