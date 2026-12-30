# Java 应用后端状态

更新于 2026-12-30。

## 当前实现

- 源码和 Docker 构建默认通过阿里云 HTTPS 镜像下载 Maven Central 依赖。Windows JDK 17 上执行 `./service.ps1 verify`，控制脚本 28 项通过，Java 测试 147 项通过、6 项跳过。WSL CentOS 10 生产镜像构建通过。
- local、test 的准备和启动复用未变化的 JAR。Windows PowerShell 5.1 与 7 都通过离线 `verify`，控制器 28 项、Java 147 项通过，另有 6 项跳过。隔离工程实测安装后 `prepare` 和 `start` 跳过打包，缺少指定配置文件仍阻断。实包检查确认删除的资源不再入包。WSL CentOS10 通过 Bash 替身回归，覆盖初始化器改名工程。本轮未连库或启动后端常驻服务。
- 首次确认和 `db-inspect` 优先显示配置生效后的连接入口，额外标注与入口不同的 PostgreSQL 服务端地址。首次开通管理员时先显示密码要求，校验失败后说明原因并只重问密码。连接、绑定和密码规则不变。
- Windows JDK 17 离线 `verify` 通过，Java 测试 147 项通过、6 项跳过，Windows 控制脚本 21 项通过。新增回归覆盖地址转换、端口映射、IPv6 直连、密码重输、UTF-8 字节上限和取消输入。
- Windows 数据库交互命令兼容输入代码页 936、输出 UTF-8 的组合。隔离测试 JAR 直接调用地址显示和密码读取逻辑，PowerShell 5.1 和 7 实测中文地址显示，7 另验隐藏重输、正常退出及报错后恢复输入编码。未连接云数据库。

- [首次启动与生产交付](startup.md)改为单账号、v2 项目登记，独立变更或显式 auto 可在已绑定只读目标上执行。2026-12-29 Windows JDK 17 构建和 verify 通过，审阅导出对照 JAR 一致。PG17 专库验证首迁、首管、并发只读绑定和目标拒绝。登录夹具用 JDK 21 实测纯注入、显式文件、Cookie、me、退出和撤销。Linux 镜像与 systemd 待验。

- Spring Boot 4 认证基座保留五个 Maven 模块、`/api/auth/*`、PostgreSQL 主库、可选 Oracle 和 Redis 或数据库缓存。新版 PostgreSQL 使用受控 Flyway 修订，Oracle 和外管模式仍由 DBA 独立负责结构与种子。
- 统一入口 `service.sh` 和 `service.ps1` 管理开发 JAR。Linux 支持生产检查和运行，交付 `app.jar`。Dockerfile 从父子 POM 和源码构建，容器使用 JRE 17、15011 端口和 `/app/data` 持久卷。
- 三套环境各自选择 APP_ENV，认证配置分项读取。预检拒绝缺少必需凭据或未替换的占位值。就绪以 `/api/actuator/health/readiness` 为准。
- 认证保留登录、当前用户、退出、改密。登录只收账号与密码。本地网页使用服务端 HttpOnly Cookie，API 使用 Bearer。默认 72 小时固定到期，每次鉴权按成员版本读取有效授权。退出只撤当前登录，停用全撤。
- 实现成员、角色与可分配权限接口及只读产线工装台账。换人按同一请求关联旧会话撤销与新登录结果。角色与权限增减分行记录，管理变更与全部成功审计同事务，拒绝单独记录。新版由受控入口开通首管；旧版手工部署由 DBA 输入首管账号和 BCrypt 散列，详见[数据库指南](database/README.md)和[派生配置](project-guide.md)。
- [助手内部访问](api.md#选装助手的服务访问)默认关闭。启用后，服务凭独立令牌与应用绑定解析一次登录、按原登录判断权限，并在读取在用工装前重新检查助手权和台账权。可分配权限目录由显式业务项与启用的菜单取交集。新库种子和既有应用增量均不自动授予助手权。
- [可选芯境入口](api.md#可选芯境入口与成员关联)独立验签并复用应用会话。支持待授权、预关联、普通基础角色自动开通及成员页开通或关联。入口关闭保留本地限制，未接入项目不注册芯境操作。新增 [DBA 输入及首管说明](database/README.md#芯境身份与首管)。

## 最近验证

- v2 本机开发已验证独立启动、派生工程首次登录和停服后重启。配置入口、数据库和浏览器验证分版本记录。
- 2026-12-30，独立源码新增 `update [local]` 并补齐已有三套环境文件时 `start`/`run local` 的安全同步（单一声明驱动 `scripts/setup_local.py`，五模板字节一致），复用 `maven-inputs` 跳过未变化依赖重装并保留 JAR 复用与 `prepare` 边界。Windows 离线实测引擎同步 8 项 + 原有首次引导 4 项、依赖跳过与 JAR 收据保留、真实 `service.ps1` + `setup_local.py` 端到端 6 场景、PowerShell 5.1/7 与 Git Bash `tests/ops/setup_launcher.py` 3 组、Windows 控制脚本 28 项均通过；WSL CentOS 10 通过 `tests/ops/setup_launcher.py bash`、`tests/ops/service-contract.sh`、`tests/ops/jar-reuse.sh` 与 Linux 依赖跳过回归。未连接数据库、未执行真实 Maven 联网下载或启动常驻服务。

- 2026-12-29，独立源码新增 `setup [local]`，首次 `start` 或 `run` 可在加锁前继续本地初始化。Windows PowerShell 5.1、PowerShell 7 和 Git Bash 的 `tests/ops/setup_launcher.py` 均通过，使用隔离副本、模拟引擎与控制器终点，覆盖失败阻断、成功续行和跳过条件。本轮未在原生 Linux 验证，真实安装与启动由平台联验。

- 2026-12-29，Windows JDK 17，`./service.ps1 verify` 控制器 21 项通过，Maven 148 项中通过 142 项、跳过 6 项。预检复用 JAR，源码安装会打包，清理后先 build。另验派生默认值、业务必填、Redis 缺项及具体网卡地址。PG17 外管库实际首管与登录、模拟对端业务域双序和漂移拒绝通过。真实 Agent 新版组合待验。

- 平台使用 3782c5d 配套 Agent 84a0e92 实测先后登记、首管、只读重启、登录与无模型分支。

- 2026-12-28，Windows JDK 17，Flyway 11.14.1 在 PostgreSQL 17 专库完成三版首迁与重跑，只读检查历史、角色和待开通状态。构建 JAR 的 production 双账号短任务与接收端已在 PG17 验证，拒绝缺凭据与旧交接。Linux 原生托管与容器运行待验。

- 2026-12-28，Windows 隔离副本构建后，对 PostgreSQL 17 专库执行 db-inspect 和 db-validate。空库检查成功，版本校验拒绝，两次均未创建对象。

- 2026-12-28，Windows。新项目 local 默认 PostgreSQL 缓存。check 只核对配置与工具链。隔离脚本用例覆盖显式 Redis、私有覆盖、桥接和芯境缺项，启动声明通过两组名称派生校验。

- 第六批开发 Compose 单独选择 [development 阶段](operations/runtime.md#镜像与验收)，默认构建仍为 production。WSL CentOS 10 通过 Linux 控制脚本、原生与容器配置契约，开发启动参数使用 Java 替身校验。未在本轮运行 Docker、JVM 或数据库。

- 2026-12-27，Windows，PowerShell 7.6.11，JDK 17.0.12，Maven 3.9.9。离线 `./service.ps1 verify` 通过。Windows 控制契约 21 项通过，Maven 143 项中 137 项通过，跳过 PostgreSQL 缓存 4 项与 Redis 2 项。
- 隔离 MockMvc 使用真实 Spring Security、凭据签发与 Springdoc。system 组导出 12 个路径共 14 个操作，校验登录两种响应、认证方式、错误与 204。已验证换人、签发失败、审计延迟、重复清空、两侧各 100 个角色 ID、后续审计行失败回滚及改密条件绑定。MyBatis 解析与 Druid PostgreSQL 检查不连接数据库。
- 已启用内部控制器验证公开契约不变。离线覆盖同账号多次登录隔离、退出与换号、到期与停用、撤单权、授权后取数前失效、存储故障、审计脱敏、两项权限写入失败回滚，以及更换工装数据和空集。
- 选配 xinjing 组独立导出 2 路径 3 操作。使用临时密钥验证根路径与子路径、8192 字符上限及超长拒绝、原 Cookie 隔离、签发失败和本地名单。用替身检查待授权、主体核对、只授普通角色、关联保留权限与事务回滚。复验准入拒绝、并发确认、仅记录锁定编号的冲突审计、首尾空白及显式 null 混填拒绝。独立核验空页与 64 种关联字段组合。补充重复确认与抢占目标的审计、首跳及预关联主体的 UTF-8 1024 字节边界后，定向 48 项通过，两份导出内容不变。

## 待验收

- 本机结果不覆盖所有模板最新版本的全组合复跑，也不覆盖 Linux 生产托管、回滚和恢复。

- 选装芯境还需平台核验数据库并发、首管通道、真实首跳与公钥部署、代理日志保护和跨站新标签页。
- 选装助手还需核验 DBA 权限增量、应用与环境绑定、代理隔离、真实会话及跨服务运行和历史复核。
- 平台在授权环境核对新库 DBA 输入、真实角色关联、事务并发与回滚、缓存故障、审计落账、同源代理和派生应用的浏览器行为。未验证本版 Linux 发布、完整容器镜像、生产托管启动或容量。
