# Java 后端文档

Spring Boot 4 应用后端模板：认证基座 + `app-business` 业务承载。新业务使用 app-business；通用 Java/Spring 规范只引用仓库外层 standards，本目录保留当前后端实际需要的说明。

| 现在要做什么 | 阅读入口 |
| --- | --- |
| 安装、配置、启动和构建 | 本页下方 |
| 开发业务、模块分层、事务与日志 | [开发约定](development.md) |
| 写接口、授权、分页、错误码 | [接口规范](api.md) |
| 开发前明确真实需求和验收 | [功能设计空白模板](designs/template.md) |
| 配置数据库与缓存 | [数据源](operations/datasources.md)、[缓存](operations/cache.md) |
| JAR、镜像、上传目录与生产预检 | [运行说明](operations/runtime.md) |
| 正式发布与回退 | [交付流程](delivery.md) |
| 健康、指标、日志与容量 | [可观测性](operations/observability.md) |
| 为新建数据库准备 SQL | [DBA 说明](database/README.md) |
| 当前实现与最近验证 | [工程状态](STATUS.md) |
| 可选能力与当前决定 | [能力选配](feature-selection.md) |
| 派生新项目 | [使用与派生指南](project-guide.md) |

## 配置与运行前提

工具链要求 JDK 17 与 Maven 3.9.x（构建镜像钉 17.0.20 / 3.9.16），通过 JAVA_HOME 和 PATH 定位。先准备 PostgreSQL 与选定的缓存后端；Oracle 默认关闭。应用和工程脚本不创建数据库、表、迁移或种子。

| 文件 | 用途 |
| --- | --- |
| startup.json 和 .env.example | 公开声明与开发样例，真实输入只在本机或运行环境提供 |
| .env.<环境> | 仅本服务的私有输入，进程值优先，缺省使用声明中的安全值 |
| app-server/src/main/resources/application.yml | 基座公共配置 |
| application-datasource.yml | 数据源公共装配 |
| application-local.yml / application-test.yml / application-production.yml | 环境配置；test/production 默认关闭 Swagger |

数据库、Redis、Token 等真实凭据由运行环境或本机覆盖提供。标准配置不保存真实秘密。CACHE_TYPE 默认 redis，选择 database 时按[缓存说明](operations/cache.md)预备表及权限；基座表保持 PostgreSQL。

## 日常命令

在工程根目录执行：

| 操作 | Linux | Windows 原生 |
| --- | --- | --- |
| 准备依赖 | bash service.sh install | ./service.ps1 install |
| 完整验证 | bash service.sh verify | ./service.ps1 verify |
| 前台调试 | bash service.sh run local | ./service.ps1 run local |
| 查看状态 | bash service.sh status | ./service.ps1 status |
| 跟随日志 | bash service.sh logs | ./service.ps1 logs |
| 后台启动 | bash service.sh start local | ./service.ps1 start local |
| 测试环境重启 | bash service.sh restart test | ./service.ps1 restart test |
| 停止服务 | bash service.sh stop | ./service.ps1 stop |
| 构建 JAR | bash service.sh build production | ./service.ps1 build production |
| 清理产物 | bash service.sh clean | ./service.ps1 clean |

首次 `install` 准备依赖并生成 `app-server/target/java-backend-template.jar`。Windows 与 Linux 源码下的 `prepare`、`run`、`start`、`restart` 在 local 和 test 复用匹配的 JAR。主源码、资源、Maven 构建输入变化，或 JAR 缺失、被替换时会重新打包。修改工程或模块 POM、`.mvn/maven-settings.xml` 后，先停服并重新执行 `install`。

改代码或运行配置后用 `restart local` 让新进程加载变更。只改 `.env.local` 无需打包。重复 `start local` 会保留已就绪的同一实例。`build` 强制打包并跳过测试，完整测试使用 `verify`。源码生产运行从 `bash service.sh install production` 开始，正式原生包使用 `app.jar`。

Linux 启停依赖 /proc、setsid 等工具；Windows 使用自己的[脚本与进程记录](../scripts/windows/README.md)，不混用 Linux 依赖/运行状态。当前验证与工具链边界见[工程状态](STATUS.md)，脚本存在不等于本机已完成运行验收。

## Maven 依赖与缓存

install 默认使用 --update-snapshots（-U），重查缺失 release 与更新 SNAPSHOT，保留已下载依赖。先修复仓库、代理、证书或网络问题再重试；-U 不能修复实际 401/403、超时、不存在的版本，也不保证替换损坏 JAR。定位具体坐标后处理对应缓存，不删除整个 .m2/repository；离线模式 -o 不能补齐缺失依赖。

源码脚本和 Docker 构建默认使用项目 [`.mvn/maven-settings.xml`](../.mvn/maven-settings.xml) 中的阿里云 Maven Central 镜像，本地缓存位于当前用户的 `.m2/repository`。需要独立缓存时可设置 `MAVEN_ARGS='-s .mvn/maven-settings.xml -Dmaven.repo.local=/绝对/缓存目录'`；该变量替代默认参数，继续使用项目源时保留 -s。脚本不修改全局 Maven 设置。参数说明见[Maven CLI](https://maven.apache.org/ref/3.9.16/maven-embedder/cli.html)。

## 文档维护边界

开发规则归 development.md，接口和错误码归 api.md，缓存/数据源/观测归 operations/，DBA 文件归 database/。designs/ 保存空白模板及[本地登录与授权设计](designs/foundation-local.md)；已实现基座功能的说明并入对应专题，不另存重复功能记录。源码旁模块 README、AGENTS 和全工程状态继续各守原位。
