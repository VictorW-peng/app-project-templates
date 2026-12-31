# Java 后端文档

Spring Boot 4 应用后端模板：认证基座 + `app-business` 业务承载。新业务统一在 `app-business` 开发；通用 Java/Spring 规范只引用仓库外层 standards，本目录维护当前后端实际所需的工程文档。

| 现在要做什么 | 阅读入口 |
| --- | --- |
| 安装、配置、启动和构建 | 本页下方 |
| 开发业务、模块分层、事务与日志 | [开发约定](development.md) |
| 写接口、授权、分页、错误码 | [接口规范](api.md) |
| 开发前明确真实需求和验收 | [功能设计空白模板](designs/template.md) |
| 首次启动、PostgreSQL 受控迁移与首管开通 | [首次启动与数据库交付](startup.md) |
| 配置数据库与缓存 | [数据源](operations/datasources.md)、[缓存](operations/cache.md) |
| JAR、镜像、上传目录与生产预检 | [运行说明](operations/runtime.md) |
| 正式发布与回退 | [交付流程](delivery.md) |
| 健康、指标、日志与容量 | [可观测性](operations/observability.md) |
| 为独立/外管数据库准备手工 SQL | [DBA 说明](database/README.md) |
| 当前实现与最近验证 | [工程状态](STATUS.md) |
| 可选能力与当前决定 | [能力选配](feature-selection.md) |
| 派生新项目 | [使用与派生指南](project-guide.md) |

## 配置与运行前提

工具链要求 JDK 17 与 Maven 3.9.x（构建镜像固定 `17.0.20` / `3.9.16`），通过 `JAVA_HOME` 和 `PATH` 定位。运行前需准备好 PostgreSQL 主库与所选缓存后端（Oracle 默认关闭）。

- **数据库与迁移边界**：应用和工程脚本不自动创建数据库实例或账号，但已内置 Flyway，可通过 `prepare` / `db-migrate` 受控入口核对目标库归属并持锁执行版本化迁移（开发专库确认后默认 `auto`，测试与生产默认 `validate`，详见 [首次启动与数据库交付](startup.md)）。`docs/database/` 下的手工 SQL 仅供独立 DBA 审阅或外管环境手工初始化，不会被应用或脚本直接执行。
- **缓存默认值**：本地 `local` 默认 `CACHE_TYPE=database`（复用 PostgreSQL 共享缓存表 `sys_cache_entry`），`test` 与 `production` 默认 `redis`，也可按需在对应环境显式切换（详见 [缓存说明](operations/cache.md)）；基座主库始终保持 PostgreSQL。

| 文件 | 用途 |
| --- | --- |
| `startup.json` 和 `.env.example` | 公开配置声明与开发样例，真实凭据仅在本机或运行环境提供 |
| `.env.<环境>` | 仅本服务的私有环境配置（进程显式值优先，缺省取声明中的安全默认值） |
| `app-server/src/main/resources/application.yml` | 基座公共配置 |
| `application-datasource.yml` | 数据源公共装配 |
| `application-local.yml` / `application-test.yml` / `application-production.yml` | 分环境配置（`test`/`production` 默认关闭 Swagger） |

数据库、Redis、Token 密钥等敏感凭据必须由运行环境或本机私有文件注入，标准配置中不保存真实秘密。

## 日常命令

在工程根目录执行：

| 操作 | Linux | Windows 原生 |
| --- | --- | --- |
| 准备依赖 | `bash service.sh install` | `./service.ps1 install` |
| 完整验证 | `bash service.sh verify` | `./service.ps1 verify` |
| 首次数据库准备 | `bash service.sh prepare local` | `./service.ps1 prepare local` |
| 前台调试 | `bash service.sh run local` | `./service.ps1 run local` |
| 查看状态 | `bash service.sh status` | `./service.ps1 status` |
| 跟随日志 | `bash service.sh logs` | `./service.ps1 logs` |
| 后台启动 | `bash service.sh start local` | `./service.ps1 start local` |
| 测试环境重启 | `bash service.sh restart test` | `./service.ps1 restart test` |
| 停止服务 | `bash service.sh stop` | `./service.ps1 stop` |
| 构建 JAR | `bash service.sh build production` | `./service.ps1 build production` |
| 清理产物 | `bash service.sh clean` | `./service.ps1 clean` |

- 首次 `install` 会解析依赖并生成 `app-server/target/java-backend-template.jar`。在 `local` 和 `test` 环境下，`prepare`、`run`、`start`、`restart` 会复用匹配的 JAR；仅当主源码、资源、Maven 输入变化，或 JAR 缺失/被替换时才重新打包。修改工程或模块 POM、`.mvn/maven-settings.xml` 后，请先停服再重新执行 `install`。
- 修改代码或运行配置后执行 `restart local` 加载变更；仅修改 `.env.local` 无需重新打包。重复 `start local` 会保留已就绪的同一实例。`build` 强制打包并跳过测试，完整测试请执行 `verify`。源码生产运行从 `bash service.sh install production` 开始，正式原生包使用 `app.jar`。
- Linux 启停依赖 `/proc`、`setsid` 等工具；Windows 使用专属 [脚本与进程记录](../scripts/windows/README.md)，不与 Linux 混用依赖或运行状态。当前验证边界见 [工程状态](STATUS.md)。

## Maven 依赖与缓存

`install` 默认使用 `--update-snapshots`（`-U`），以重查缺失 release 并更新 SNAPSHOT，同时保留已有缓存。遇到 401/403、超时、版本不存在或损坏 JAR 时，请先修复仓库、代理、证书问题或精准清理对应坐标目录，避免删除整个 `.m2/repository`。

源码脚本和 Docker 构建默认使用项目 [`.mvn/maven-settings.xml`](../.mvn/maven-settings.xml) 中的阿里云 Maven Central 镜像，本地缓存位于当前用户的 `.m2/repository`。如需独立缓存目录，可通过 `MAVEN_ARGS='-s .mvn/maven-settings.xml -Dmaven.repo.local=/绝对/缓存目录'` 覆盖（继续使用项目镜像时请保留 `-s` 参数）。脚本不修改全局 Maven 设置，更多参数见 [Maven CLI](https://maven.apache.org/ref/3.9.16/maven-embedder/cli.html)。

## 文档维护边界

开发规则归 `development.md`，接口与错误码归 `api.md`，缓存/数据源/观测/运行归 `operations/`，手工 DBA SQL 归 `database/`。`designs/` 保留功能设计空白模板及基座核心设计；已实现功能的常规说明并入对应专题，源码旁模块 README、AGENTS 与 `STATUS.md` 各司其职。
