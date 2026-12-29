# Java 后端模板使用与派生指南

本套是 Spring Boot 应用后端模板：认证基座 + `app-business` 业务承载模块。能力决定见[能力选配](feature-selection.md)，当前落实和验证见[状态记录](STATUS.md)。

直接复制本套后端源码及所需项目资料，完整保留 `service.sh`、`service.ps1`、`scripts/`、`tests/`、`deploy/`、`Dockerfile`、`.dockerignore`、`compose.yaml`、`.gitignore`、`.gitattributes`、`.mvn/`、父子 POM、`startup.json` 与 `.env.example`和 DBA SQL；模板身份按本指南定点改写，不依赖仓库根脚本。

## 选择和初始化业务项目

1. 记录来源仓库、完整提交、日期、产品名称和应用标识，不将含他人未提交工作的目录当成稳定模板。
2. 确认运行形态与认证归属：独立 API 服务，或配合前端基座组成完整 Web 应用；嵌入宿主系统时确认宿主、嵌入方式、认证与权限归属及页面/API 路径。未明确前不自行删除认证能力，已有决定直接复用。
3. 按[能力选配](feature-selection.md)记录缓存后端、Oracle、Python 服务等新增或冲突决定，以及代码落实和实际验证；未决项保持待定。
4. 复制后端源码、规则、规范、模板、开发工具、锁文件和测试，不复制 .git、裸 `.env`、本机覆盖、真实凭据、target、dist、.runtime、日志或机器缓存。README、AGENTS、docs 索引和状态按新项目事实改写，不携带模板历史验收作为新项目结论。
5. 保留 `template.json`，按[交付说明](delivery.md)创建 `application.json`，注明业务名称、版本、目录与采用的模板基线版本和提交。项目身份按本指南在 README、AGENTS、docs、Maven 坐标、Spring 应用名、Dockerfile 和两端脚本中的构建 JAR 名定点改写；产品版本、框架基线和第三方版本分开管理，禁止全仓替换 app 或版本号。
6. 由 DBA 审核准备独立数据库和账号；保留模板随附的版本化修订、授权清单和 DBA 审阅材料。仅支持受控迁移的新版提供此路径，其他版本仍按 DBA 手册执行。不得自动接管已有库。数据库、缓存、端口和认证存储按应用隔离，现有业务库不能重跑新建模板。
7. 在本项目自己的状态记录中区分决定、实现、静态检查、自动化、真实依赖联调和目标验收，没有证据的事项保持待验证。

模板不替未来业务项目决定运行形态与能力选项。

## 独立网页的本地登录

新版在准备好专库和账号后，先运行 `service.ps1 prepare local` 或 `bash service.sh prepare local`，核对脱敏目标并按需隐藏输入指定首管。中断后用 `admin-init local` 继续。非交互首管仅通过 `FIRST_ADMIN_FILE` 指向受保护的一次性 JSON，提供 username、display_name、password 和仅芯境时的 xinjing_subject。勿将该指针写入常规环境文件。旧版保留 [DBA 输入](database/README.md)。新项目 local 默认 `CACHE_TYPE=database`，显式选择 Redis 需提供连接和密码，同时为每个应用和环境分配独立 `CACHE_KEY_PREFIX` 和运行时 `TOKEN_SECRET`。签名使用密钥的 UTF-8 字节，部署方提供高熵随机密钥，轮换会使既有登录失效。

|配置|派生检查|
|---|---|
|spring.application.name|初始化器定点改写为应用标识（字母、数字、下划线或连字符），Cookie 名为 `app_session_<应用标识>_<环境>`。同步缓存前缀与前端应用标识，重导 Springdoc 以更新 Cookie 名。|
|AUTH_WEB_ORIGINS|逗号分隔的准确网页源，不带路径、尾斜线或通配符。local/test 默认 `http://127.0.0.1:15010,http://localhost:15010`。生产必须显式注入 HTTPS 源，缺失或非法会导致 Spring 启动失败。|
|AUTH_COOKIE_PATH|默认 `/api`。前端 PUBLIC_PATH 为 `/orders/` 时使用 `/orders/api`。同源代理将 `/orders/api/auth/me` 转到 Java 的 `/api/auth/me`。|
|AUTH_COOKIE_PERSISTENT|默认 true，网页 Cookie 在固定期限内保留。共享终端可关闭，省略 Max-Age 与 Expires，交接仍须主动退出。|
|TOKEN_EXPIRE_MINUTES|正整数，默认 4320 分钟，仅影响新登录。Cookie 与 Bearer 均不续期。|

首次登录使用随项目交付的接口快照，无需手工导出。契约维护时同步更新 `app.name`（接口标题）与 `spring.application.name`（应用标识）。在改名后的工程执行 `./service.ps1 verify` 或 `bash service.sh verify`，由 SystemOpenApiTest 真实导出 `app-server/target/openapi/system.json`。核对 `info.title` 与 `components.securitySchemes.Cookie.name`，再将导出作为前端 `OPENAPI_SOURCE`，禁止手改快照。

代理保留 Origin、X-App-Client、Cookie、Set-Cookie、Authorization 和 X-Request-ID，禁止日志记录凭据与原始正文。生产网页全程 HTTPS，Cookie 强制 Secure。只允许可信代理设置转发头。验收时核对普通成员访问、直接撤权、退出、停用再启用、固定到期及审计。仅对新环境生效，回退应停用此组合，保留数据交 DBA，禁止回用旧缓存空间。

## 开发、环境与构建

业务遵循 Controller → Service → Mapper，统一进入 app-business；权限码与权限种子一致，Springdoc 是 API 事实源。正式业务先按[开发指南](development.md)完成设计，再实现与测试。

环境包括 local、test、production；工具链 JDK 17/Maven 3.9.x。升级需明确维护任务和对应验证，不因文档整理升级依赖。

在独立验证副本执行[开发命令](README.md)，Windows 先读 [PowerShell 入口](../scripts/windows/README.md)。初始化时只检查文件、路径、权限、文档链接与忽略规则。

在工程根先执行 `bash service.sh install`，再用 `bash service.sh build production` 打包。完整验证执行 `bash service.sh verify`。本地构建不依赖 Python 或仓库根发布脚本。

## 路径与交付

context-path 固定 `/api`，端口默认 15011；反向代理按 `<应用根>/api/*` 转发到后端，健康检查使用 `/api/actuator/health`。部署路径由目标交付项目确定。

正式原生包包含 `app.jar`、入口、生产默认值和运行说明。镜像运行层不含编译工具、宿主缓存或 DBA 输入。生产预检和持久化要求见[运行说明](operations/runtime.md)。旧项目先用原版本入口核实身份并停止旧实例，保留配置和回退材料，再切换外部任务使用的新入口。遇到无法确认的进程立即报告。

## 验收与升级

自动化按本套规则执行。目标验收另查真实数据库和缓存、认证与权限（管理员/普通用户）、API 路径、外部集成、安装升级及回滚。模拟 API、包检查和旧机器通过记录不能代替当前目标证据。

升级先比较来源基线，逐项合并框架修复、业务和 DBA 输入，保留未提交工作与凭据；隔离验证后再按已授权流程操作目标。没有实际验收前，不宣称新的稳定发布基线。

项目自己的接口、错误码、业务模块、设计模板和初始化约定随项目资料保留。通用 Java/Spring Boot 规范引用[公共规范库](../../standards/README.md)，维护仓库只保留一份公共正文。独立使用时，将 standards/ 下实际采用的 java/、database/、auth-contract.md、agent-access-v1.md、agent-access-v1.json、templates/ 资料复制到目标根 standards/，为其生成 standards/README.md 索引，并按文件位置改写链接：例如工程根文档中的 ../standards/ 保持一层，docs/ 内的 ../../standards/ 对应调整；契约测试与文档检查已兼容目标根的 standards/；SQL 原样保留，不由应用自动执行。
