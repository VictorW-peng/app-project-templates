# 应用项目代码模板

两套完整 Web 框架、两套独立服务模板和一个 Python MCP 工程。各程序在自己的目录构建，源码与外部部署项目分开维护。

通用规范集中在 [standards/](standards/README.md)；各项目自己的初始化契约、框架/业务规范、实际设计及测试继续保留在项目内。

| 工程 | 定位 | 入口 |
| --- | --- | --- |
| java-react-template/ | Java 完整版 + React，保留若依管理体系 | [工程说明](java-react-template/README.md)、[文档](java-react-template/docs/README.md) |
| python-react-template/ | 恢复的 FastAPI + React 原框架 | [工程说明](python-react-template/README.md)、[文档与来源](python-react-template/docs/README.md) |
| python-mcp-template/ | 独立 Excel/PDF MCP，无 React | [工程说明](python-mcp-template/README.md)、[文档](python-mcp-template/docs/README.md) |
| java-service-template/ | 独立 Spring Boot 服务，无前端与若依管理体系 | [工程说明](java-service-template/README.md)、[文档](java-service-template/docs/README.md) |
| python-service-template/ | 独立 Python HTTP 或 CLI 项目，无前端 | [工程说明](python-service-template/README.md)、[文档](python-service-template/docs/README.md) |

五个模板子目录已统一命名。维护工作区的总目录当前仍为 `app-service-platform/`，因工具会话占用，待关闭相关会话后再改为 `app-project-templates/`；GitHub 远程仓库名称尚未调整。完整源码传输包直接使用下方的 `app-project-templates/` 作为解压根目录，不受维护工作区尚未改名的影响。

总目录改名后，需要在新主仓库执行 `git worktree repair`，修复现有关联工作树的管理路径，再核对 Git 状态。当前未改动关联工作树。

```text
app-project-templates/
  standards/                跨项目通用规范与通用设计简报
  java-react-template/       frontend/、backend/、docs/
  python-react-template/     frontend/、backend/、docs/
  java-service-template/     独立 Java 服务，src/、docs/
  python-service-template/   独立 Python 服务或 CLI，src/、docs/
  python-mcp-template/       独立 MCP 源码和 docs/
```

按上表进入所选工程；使用、派生、项目专项规范和当前状态都在各工程自己的 docs/ 中维护；通用规范引用根 standards/。根 [AGENTS.md](AGENTS.md) 只维护共同规则，仓库不设总 docs/。完整 Web 项目确认独立系统或嵌入页面；独立服务确认 HTTP/CLI、认证归属、API 路径和外部依赖，复用已有能力决定。

需要页面和管理体系时选择 Web 框架；只提供接口或后台处理时选择独立服务；提供 MCP 工具时选择 python-mcp-template。已有业务项目保留原有结构，按需引入规范与脚本，不因模板分类自动迁移。

## 独立使用与开发规范

五套模板分别独立使用。选择需要的一套，按本套初始化指南直接复制源码、开发工具、测试、锁文件、Windows/Linux 脚本及三份标准配置；项目名称和能力选择按实际业务改写。安装、验证、构建与启停均使用本程序自己的脚本。

公共规范在维护仓库的 standards/ 只保留一份。复制为独立业务项目时，把该套采用的公共规范放到目标根 standards/，重写目标规范索引及文档相对路径；各套初始化指南列出采用范围。项目自己的专项规范和 DBA SQL 随所属项目保留。

README 负责使用入口，AGENTS 定义就近执行规则，开发指南定义本套架构、接口、数据与完成标准，初始化指南定义复制和身份改写。新项目验收从实际结果开始记录；模板版本以来源提交及本项目元数据为准，不沿用模板历史验收作为新项目结论。

## Windows 原生入口

七个可运行目录各自提供 `windows/`，使用 PowerShell 5.1 或 7，直接调用本机工具链。Linux 保留原 Shell 入口。安装、验证、构建、启停和清理的 Windows 用法见：

| 程序 | Windows 说明 |
| --- | --- |
| java-react-template/frontend/ | [脚本与运行约定](java-react-template/frontend/windows/README.md) |
| java-react-template/backend/ | [脚本与运行约定](java-react-template/backend/windows/README.md) |
| python-react-template/frontend/ | [脚本与运行约定](python-react-template/frontend/windows/README.md) |
| python-react-template/backend/ | [脚本与运行约定](python-react-template/backend/windows/README.md) |
| java-service-template/ | [脚本与运行约定](java-service-template/windows/README.md) |
| python-service-template/ | [脚本与运行约定](python-service-template/windows/README.md) |
| python-mcp-template/ | [脚本与运行约定](python-mcp-template/windows/README.md) |

Windows 进程记录与日志放在各程序 `.runtime/windows/`，Python 默认虚拟环境为 `.venv-windows/`。前端依赖切换系统后重新安装。各套模板独立携带脚本与内部辅助文件；Windows 构建成功与目标 Linux/公司环境验收分别记录。

## 三套环境配置

七个运行目录直接提供可提交的 `.env.local`、`.env.test`、`.env.production`，不需要从 example 文件复制。local 用于开发，test 用于测试，production 用于生产；配置只保存默认值与占位值，真实地址、账号和凭据由环境注入。测试环境使用独立的数据库占位名称和缓存命名空间，实际测试资源需自行配置。

Linux 使用 `bash ./start.sh test`、`bash ./restart.sh test`，Windows 使用 `./windows/start.ps1 test`、`./windows/restart.ps1 test`；切换环境先停止或重启，构建使用 `build.sh test` 或 `windows/build.ps1 test`。生产启停仍由外部交付流程管理。test 不启用 local 示例/默认权限；MCP test 与 production 都要求注入入口 Token。

Git 与源码包包含三份标准配置，排除 `.env.<环境>.local`、`.env.private` 等本机文件。Java 后端原本的私有配置已保留为 `.env.local.local`、`.env.production.local`，启动按“进程环境 > 本机覆盖 > 标准文件”读取，未写入默认配置或交付包。

## 各工程构建

| 执行目录 | 命令 | 主要产物 |
| --- | --- | --- |
| java-react-template/frontend/ | `bash ./build.sh production` | dist/ |
| java-react-template/backend/ | `bash ./build.sh`；完整验证 `bash ./verify.sh` | platform-server/target/java-react-template-backend.jar |
| python-react-template/frontend/ | `bash ./build.sh production` | dist/，含 runtime-config.json |
| python-react-template/backend/ | `bash ./build.sh production` | dist/，含源码、锁定依赖、启动入口与所选 wheels |
| python-mcp-template/ | `bash ./build.sh production` | dist/ 中的 MCP 归档和 SHA-256 |
| java-service-template/ | `bash ./build.sh production`；完整验证 `bash ./verify.sh` | dist/app.jar、配置示例、运行说明和 SHA256SUMS |
| python-service-template/ | `bash ./build.sh production`；完整验证 `bash ./verify.sh` | dist/python-service-template.tar.gz 和 SHA256SUMS（源码与锁文件，无 wheels） |

在目标目录执行 install.sh 准备依赖，start/restart/stop 管理开发服务。各程序 build.sh 与 Windows build.ps1 只生成应用产物，不自动执行测试或 lint。Java 跳过测试编译与执行；前端仅检查应用与 Vite 构建配置；Python 产物不包含 tests/ 或 windows/tests/。后端与独立服务通过 verify.sh / windows/verify.ps1 单独验证；前端使用 npm run typecheck、lint、lint:styles、npm test，或 Windows verify.ps1。测试源码保留在模板中，初始化业务项目时仍按本套指南保留。运行环境、实际配置及工具链详见本工程 docs；不跨系统复用依赖和运行缓存。

两套 Web 对应 app-deploy-platform 的 Java/Python Docker 或原生目录：React dist 内容放 frontend/，Java JAR 放 backend/app.jar，Python dist 内容放 backend/；MCP 单独运行。真实数据库、权限、代理与业务须另行验收，构建成功不代表目标部署完成。

两套独立服务按各自运行说明交给外部服务管理器；外部部署配置与源码分开维护。

## 清理入口

两套 Web 在 frontend/、backend/ 分别提供 clean.sh；两套独立服务与 MCP 在工程根提供 clean.sh。各工程的清理范围见自身说明；独立服务和 MCP 保留配置、虚拟环境及运行日志，只删除构建/检查产物。存在 PID 记录时先按所在工程的 stop.sh 处理，不通过清理脚本终止进程。

模板名称、展示身份和包元数据采用统一命名。Java/Python 源码包名、既有数据库与 Redis 命名空间保留兼容约定，派生业务时按实际隔离需求配置。原始来源版本保留在工程入口，修改过程由 Git 追溯。

## 源码交付快照

工作盘 02.Install/app-project-templates/20261103/app-project-templates.zip 是公共规范整理、文档清理、Windows 脚本与三环境配置补充之前的快照，尚未确认公司端应用。该文件保持原样；交付当前版本时需重新制作完整源码包，包含根通用规范一份、各项目专项资料、Windows 脚本和三份标准环境配置，排除本机私有覆盖。
