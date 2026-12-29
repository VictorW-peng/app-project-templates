# 新项目环境与首次启动 v2 设计

规格见 [spec.md](spec.md)。基线 d7f9626，平台契约 7b3fbe6，规格与接口由平台负责人核对。

## 模块与接口

### 本仓责任与现状差异

- D1、D2。各工程的 startup.json 与 template.json 同级，五份独立声明按初始化器 docs/startup/contract.md、startup.schema.json、derive.json、inputs.example.json 和 env.cases.json 接入。保留模板 ID、工具版本、能力及升级保护，identity 只留非环境公开锚点。框架 inputs 与 business_inputs 不重名。三类普通来源均为 process、environment_private。FIRST_ADMIN_FILE 限 first_admin、admin_tty 和 admin_file。不得声明 APP_ENV、旧迁移凭据或任意可执行表达式。
- 根与各工程 AGENTS.md、初始化和交付指南、配置示例、复制清单、脚本与契约测试同步替换公开三环境文件、覆盖文件、双账号和交接步骤。standards/database/postgresql-database-standard-v1.1.md §10 对本次新项目增加单账号受控例外，保留 DBA 审阅及旧版流程。五工程尚无单独领域术语表或本地 ADR，沿用 GLOSSARY-MAP 和平台 ADR 0001。既有修订和 v1 参考资料保持不变。
- D6。初始化器负责公开装配、私有文件渲染与同步保护、组内账号和桥接一致性、根 dev 命令及五个 Skill。应用仓只提供服务能力，按选项给出可复制约定。Agent 仓负责模型可用性与轻量登录。本仓保留登录、助手授权、前端模块边界和代理顺序，不做 UI 调整。

### 运行入口

| 模块 | 入口与改造 | 保留约束 |
| --- | --- | --- |
| 五模板控制器 | service.ps1、service.sh、scripts/windows 和 scripts/linux 入口先解析选择器，检查、准备与启动复用相同文件语法，仅传递本次参数和必要进程输入 | 依赖锁收据、现有状态与日志位置、PID 身份和创建时间校验，只有确认失效的记录可清理 |
| Java 应用和独立服务 | AppApplication、ServiceApplication 在短动作和 Spring 绑定前统一读取本服务配置，注入 Spring 属性，独立数据库命令也读同一结果 | JDK 17，不在 JVM 参数携带秘密，不依赖 Python 运行时 |
| Python 应用和独立服务 | src/app/core/config.py、src/service_app/config.py 按声明加载后映射到既有 Settings。HTTP、CLI、引导及数据库动作共用输入 | Python 3.13、既有 Pydantic 校验，停用框架隐式文件来源，不以旧键覆盖新值 |
| React | vite.config.ts 和 scripts 下开发与构建入口关闭 Vite 自动环境加载，开发按有效端口和代理启动，构建从公开声明取 PUBLIC_PATH | 浏览器仅收到公开白名单，保留 runtime-config JSON 正文、预算和子路径 |
| 运行与发布 | Dockerfile、.dockerignore、compose.yaml、compose.prepare.yaml、deploy/、scripts/release.py、原生与离线打包移除私有配置和旧交接依赖 | 模板可独立复制，标签发布仍由 Linux 工程入口执行，常驻端无首管输入 |

## 数据结构

### 配置

每项至少声明 key、kind、sensitive、scope、when、required、sources、purpose、remedy、defaults、empty_allowed。defaults 仅按环境保存安全字符串。派生关系限初始化器枚举，敏感项无默认。本地签名和桥接密钥由初始化器生成。样例按主题中文分组、逐项说明、未指定项注释。仅跟踪 .env.example，忽略 .env* 其余项、.startup 和 .runtime。原三份已跟踪公开模板在本分支退役，先确认与基线一致，保护所有既有私有覆盖，不把原公开值当本机输入。

公共键 PROJECT_ID、APP_NAME、SERVER_HOST、SERVER_PORT。前端另用 PUBLIC_PATH、API_PROXY_TARGET、AGENT_PROXY_TARGET。后端共享 AUTH_WEB_ORIGINS（逗号分隔）、AUTH_COOKIE_PATH（公开路径追加 api）和登录、桥接输入。会话 Cookie 按 app_session_<后端 APP_NAME>_<环境>。两独立服务和前端 database 为 null。无库组件不调用开通或迁移。

D3。数据库七字段为 DATABASE_TYPE、DATABASE_HOST、DATABASE_PORT、DATABASE_NAME、DATABASE_USERNAME、DATABASE_PASSWORD、DATABASE_SSL_MODE。Java JDBC 凭据独立于 URL，Python 按 SQLAlchemy 驱动字段构造连接，拒绝额外参数和身份覆盖。TLS 仅 disable、prefer、require、verify-ca、verify-full，验证模式检查 DATABASE_SSL_ROOT_CERT，连接不得降低验证等级。Java 主库仅 PostgreSQL，扩展 Oracle 用 ORACLE_*，本地 CACHE_TYPE=database，选 Redis 再检查。Python 选择 Oracle 时保留服务名和 DATABASE_SCHEMA，PostgreSQL 固定 app。

### 数据库

D4。详见 [协议、结构及样例](protocol-v2/README.md)。Java 在 app-server/src/main/resources/db、Python 在 src/app/db/startup 分别交付 LF 的 v2 参考 DDL 与审定目录清单。保留发布过的 Flyway 和 Alembic 修订。只在受控空库首次执行 v2，v1 不升级。首建、追加和后续校验使用相同的服务域白名单。跨端按服务和域验证登记、历史表、对象清单、属主、ready 和依赖，禁止通过批准整个 schema 跳过对象检查。

Java 由 DatabaseTarget、Migration、Stream、Privileges 和 FirstAdmin 分别负责目标与目录、锁及写入、版本、授权和首管。Python 由 target、migration、streams、permissions 和现有开通入口完成。取消 Java Handoff 与 Python handoff、独立凭据及其调用，保留同库证明。单账号不再假设运行登录只有 DML，核对必要权限、受管对象实际属主和公共授权。账号有本应用对象管理权，必须用应用层继续约束成员、审计和工具访问。

## 关键流程

1. **加载**。开发缺省 local，命令和进程 APP_ENV 若都给出须一致。拒绝空、未知和文件内选择器。仅选择本组件当前文件，生产部署无显式文件时只依赖注入和声明安全值。APP_ENV_FILE 只由本服务进程选择，禁止写入环境文件，显式指定不可读即失败。根与 Compose 不得将同一文件无差别分发。按 UTF-8 无 BOM、LF 或 CRLF、首个等号、去外围空格与制表符、单层配对引号解析。拒绝重复、孤立 CR、NUL、非法行和多行值。按键是否存在确定进程、文件、声明优先级，不经 shell 执行或隐式插值，不让 Windows 转发吞掉显式空值。失败返回键名和补齐方式。
2. **核准**。prepare 从只读探查开始，local/test 真实终端可核对实测内网专库后输入 yes。生产与非交互须预置 .startup/targets/<环境>.json 或受控外部批准文件。按协议复核全部证据。仅允许受控批准文件通过可选 approved_empty_schemas 列明对端预建空域，不扩大本服务 domains。缺 database_id 先核实安全创建、原子替换及原批准未变，持锁复查后再写库。提交中断复核后沿用原标识。已绑定不试写目录。
3. **准备与就绪**。D5。默认 test/production validate，只读拒绝空库或待升级。显式 db-migrate 在 validate 下允许，disabled 禁止迁移且仍验目标、连通性、业务访问和首管。auto 在应用启动前持锁检查，覆盖 systemd 和容器冷启动。同版不写，失败停止。先取库锁再取工具锁，独立连接交叉证明同库。框架和业务分别核对起点、目标和依赖，不自动改历史、补授权、降级或清库。完成后用应用连接重验。db-validate 全程只读，开通由登录方按需另行执行，首管锁在库锁之后。保留芯境通道检查，已有首管不读取一次性输入。
4. **服务探针**。保留短动作 v1，JSON 输出单条脱敏结果，退出 0 完成、1 阻塞、2 参数或协议错误。开发就绪响应附加 X-App-Project、X-App-Env、X-App-Service，依次为项目 ID、环境、模板 ID。生产省略，正文不变。根向导识别 IDE 实例，探针不作为停服依据。
5. **部署**。禁止构建时依赖私有文件或在任一镜像层复制。原生、容器运行时支持外部文件或纯注入。Compose 禁止默认插值读取私有值，开发仅在进程未覆盖时转换文件中的宿主回环地址，保留远端与容器名，重验实际路由。常驻绑定目录只读，首次准备通过专用覆盖文件可写。去掉交接脚本、套接字、短时凭据及发布要求。

## 测试设计

| 故事与决策 | 验收 | 接缝和局限 |
| --- | --- | --- |
| 1–5、22，D1–D2 | A4、A5、A7 | 公开声明、初始化器校验器、模板派生及 Git 索引，验证声明与样例、业务保护及忽略。跨克隆同步和 Git 故障需初始化器联验 |
| 3–6、10、19，D2–D3、D6 | A4、A6、R2-4 | 控制器、IDE 主入口、HTTP 与 CLI，覆盖共享环境用例、端口、健康三头、生产省略与假密钥脱敏。只测解析不代表真实登录 |
| 7–8、20–21，D6 | A1、A3、R2-2 至 R2-4 | 无私有文件构建、根和子路径、假密钥扫描交付包与镜像各层、纯注入和显式文件。静态检查不能代替 Linux 镜像与重启 |
| 9、11–18、20，D4–D5 | A2、A3、A6、R2-1 至 R2-3 | 专用隔离库运行服务命令，按协议正反例核对实际状态、重启、并发、断连、首管和登录。目录夹具不替代三端真实双向追加 |

先跑隔离回归与工程原生 verify，前端另验 API、样式、单测、生产构建、预算和适用的端到端用例。仅对平台分配的专库执行数据库检查。证据按工程、操作系统、提交与命令记录，实机限制和跨仓验收单列。正式 sdd-review 由平台安排。

## 待确认问题

平台已批准规格、接口、测试接缝及[拆单提案](tickets-draft.md)。已取得本轮专用夹具，Agent 审阅清单与平台早期组合证据见[验证记录](verification.md)。最终固定版组合、Linux 实际镜像和独立评审由平台核对。

## 修订记录

| 日期 | 改动 | 原因 |
| --- | --- | --- |
| 2026-12-29 | 首稿 | 落实平台第二轮评审与初始化器机器约束 |
