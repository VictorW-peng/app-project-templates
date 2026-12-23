# 应用项目代码模板

一个可插拔前端基座、两套应用后端模板和两套独立服务模板。各程序在自己的目录构建，源码与外部部署项目分开维护。

通用规范集中在 [standards/](standards/README.md)（Java/Python 编码、数据库通则、[认证契约](standards/auth-contract.md)、设计模板）；前端规范随前端基座自带（react-frontend-template/docs/standards/）。

| 工程 | 定位 | 入口 |
| --- | --- | --- |
| react-frontend-template/ | 可插拔前端基座：平台层沉淀 + 模块接入 | [工程说明](react-frontend-template/README.md)、[模块契约](react-frontend-template/docs/module-contract.md) |
| java-backend-template/ | Spring Boot 应用后端：认证 + 业务基础（PostgreSQL） | [工程说明](java-backend-template/README.md)、[文档](java-backend-template/docs/README.md) |
| python-backend-template/ | FastAPI 应用后端：认证 + 业务基础（SQLAlchemy） | [工程说明](python-backend-template/README.md)、[文档](python-backend-template/docs/README.md) |
| java-service-template/ | 独立 Spring Boot 服务，无前端与认证 | [工程说明](java-service-template/README.md)、[文档](java-service-template/docs/README.md) |
| python-service-template/ | 独立 Python HTTP 或 CLI 项目，无前端 | [工程说明](python-service-template/README.md)、[文档](python-service-template/docs/README.md) |

## 端口分配

| 程序 | 默认端口 |
| --- | --- |
| react-frontend-template（开发服务器） | 15010 |
| java-backend-template | 15011 |
| python-backend-template | 15012 |
| java-service-template | 15013 |
| python-service-template | 15014 |

## 使用方式

```text
app-service-platform/
  standards/                   跨项目通用规范、认证契约与设计模板
  react-frontend-template/     前端基座：src/、docs/、tests/
  java-backend-template/       Java 应用后端：多模块 Maven、docs/
  python-backend-template/     Python 应用后端：src/app、docs/
  java-service-template/       独立 Java 服务：src/、docs/
  python-service-template/     独立 Python 服务或 CLI：src/、docs/
```

按上表进入所选工程；使用、派生、项目专项规范和当前状态都在各工程自己的 docs/ 中维护。完整 Web 项目由前端基座 + 一个应用后端组成（agent 等能力模块挂载进前端基座，后端信任基座身份）；只提供接口或后台处理时选择独立服务。

## 派生规则

五套模板分别独立使用。按本套初始化指南直接复制源码、开发工具、测试、锁文件、Windows/Linux 脚本及三份标准配置；项目名称和能力选择按实际业务改写。

- 需要登录与业务数据的应用 → `react-frontend-template + java-backend-template` 或 `+ python-backend-template`；
- agent 等 AI 能力模块挂载进前端基座，其服务作为独立服务模板部署；
- 旁挂算法或工具服务 → 对应语言的 service 模板。

README 负责使用入口，AGENTS 定义就近执行规则，开发指南定义架构、接口、数据与完成标准。新项目验收从实际结果开始记录。

## Windows 原生入口

六个可运行目录各自提供 `windows/`，使用 PowerShell 5.1 或 7，直接调用本机工具链。Linux 保留原 Shell 入口。安装、验证、构建、启停和清理的 Windows 用法见各工程 windows/README.md。Windows 进程记录与日志放在各程序 `.runtime/windows/`，Python 默认虚拟环境为 `.venv-windows/`。

## 三套环境配置

六个运行目录直接提供可提交的 `.env.local`、`.env.test`、`.env.production`。local 用于开发，test 用于测试，production 用于生产；配置只保存默认值与占位值，真实地址、账号和凭据由环境注入。test 不启用 local 示例/默认权限。

Linux 使用 `bash ./start.sh test`、`bash ./restart.sh test`，Windows 使用 `./windows/start.ps1 test`、`./windows/restart.ps1 test`；切换环境先停止或重启，构建使用 `build.sh test` 或 `windows/build.ps1 test`。生产启停仍由外部交付流程管理。

Git 与源码包包含三份标准配置，排除 `.env.<环境>.local`、`.env.private` 等本机文件。

## 各工程构建

| 执行目录 | 命令 | 主要产物 |
| --- | --- | --- |
| react-frontend-template/ | `bash ./build.sh production` | dist/，含 SHA256 清单 |
| java-backend-template/ | `bash ./build.sh`；完整验证 `bash ./verify.sh` | platform-server jar |
| python-backend-template/ | `bash ./build.sh production` | dist/，含源码、锁定依赖与启动入口 |
| java-service-template/ | `bash ./build.sh production`；完整验证 `bash ./verify.sh` | dist/app.jar、SHA256SUMS |
| python-service-template/ | `bash ./build.sh production`；完整验证 `bash ./verify.sh` | dist 归档和 SHA256SUMS |

在目标目录执行 install.sh 准备依赖，start/restart/stop 管理开发服务。各程序 build.sh 与 Windows build.ps1 只生成应用产物，不自动执行测试或 lint。后端与独立服务通过 verify.sh / windows/verify.ps1 单独验证；前端使用 typecheck、lint、lint:styles、npm test。测试源码保留在模板中。

两套应用后端对应 app-deploy-platform 的 Java/Python Docker 或原生目录；独立服务按各自运行说明交给外部服务管理器。真实数据库、权限、代理与业务须另行验收，构建成功不代表目标部署完成。

## 清理入口

react-frontend-template 在根提供 clean.sh；两个后端与两个独立服务在各自目录提供 clean.sh。各工程的清理范围见自身说明；独立服务保留配置、虚拟环境及运行日志，只删除构建/检查产物。存在 PID 记录时先按所在工程的 stop.sh 处理，不通过清理脚本终止进程。

模板名称、展示身份和包元数据采用统一命名。既有数据库与 Redis 命名空间保留兼容约定，派生业务时按实际隔离需求配置。修改过程由 Git 追溯。