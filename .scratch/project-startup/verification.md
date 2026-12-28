# 交审前自测记录

2026-12-29，应用模板工作树 feat/project-startup。规格、设计和 18 张工单的批准记录在同目录。只记录本仓自测，不代表独立评审、正式发布或三仓验收。平台负责锁定三仓版本及后续联验。

## 第 1 轮问题修复与实施人复测

下面记录 0f41b97 之后的实施人复测。原始评审历史由平台保留，独立复核与关单仍由平台处理。涉及专库的用例只连接平台授权的临时 PostgreSQL 17.12，原始登录材料仅由测试进程读取。

| 编号及工单 | 修正和实际复测 | 边界与取舍 |
| --- | --- | --- |
| R01 · 03、06、16 | 35450c2。新增用例先复现独立入口对未加引号的 `${x} #value` 二次解析。共用加载器验证四层优先级、显式空值、重复键、保留指针和 test 私有 auto。check-standalone.py 用隔离副本直调 check_config.py，缺项、非法项目名和重复键被拒，字面值通过。仅将真实运行连接放进程，项目和绑定走私有覆盖，直接执行 python -m app.bootstrap.database 的 db-inspect 和 db-validate 通过。 | 未启动生产 Web 镜像。Oracle 仍走独立流程。 |
| R02 · 02、03 | 35450c2、6db0c24。check-overrides.py 在 Windows PowerShell 5.1 先复现两端上层空数据库值被旧值覆盖，修后两端 check 均拒绝，重复键、空项目和空目标文件也拒绝。正常配置通过。 | 进程键和已选文件键独立记录，避免 PowerShell 删除空环境变量后回退。 |
| R03 · 11–14、18 | 41b8537。两套分权库在框架 3 或 003 加业务 1 或 001 起点，隔离副本增加框架列和业务新修订。仅升级框架、同号改依赖均拒绝，登记版本及对象不变。构造业务 SQL 失败，Java 两流保持 preparing，Python 回滚。修正未成功的测试修订后按同目标重跑，升至 4 或 004 和业务 2 或 002，再升业务 3 或 003。另验外部未升级流约束、实际 head 交接及错误 head 拒绝。 | 未采用同号放宽的建议，v1 的 begin_stream 禁止原号重写。兼容性变化必须新增业务修订，见 protocol-v1/README.md。按版本核对结构快照，已发布修订不改。 |
| R04 · 11、12 | 41b8537。两端 PG 分权运行方实测既有表从读插到读插改再到只读，普通视图和物化视图可查询，显式序列 nextval 成功且 setval 拒绝。Java 菜单无增删改权，实际 UPDATE 被拒，空库首管登录后仍可分配角色、工装查询、撤权并立即验证 403。 | 仅显式列入的序列给直接 USAGE 或 USAGE,SELECT。标识列无需直接序列权。各受管序列核对不可重置。 |
| R05 · 11、13、14 | 52d510b、41b8537。平台硬化空库的运行方 current_schema() 为空。修前 Java 首迁拒绝且对象为零，修后分权首迁通过。两个后端均实测异址同库、非 Web production 短任务交接、缺凭据、缺本次任务、目标版本不符和重放拒绝。两端在结束短任务前同步解锁。check-target-mode.py 在禁网 Python 3.13 临时容器内以不同非 root UID 实测写回、运行方只读和第三用户拒绝，运行方不能读任务文件。 | 脚本改用 runuser 默认切换用户环境，事先配专用组与 0640 核准文件。容器仅测 Python 文件隔离，Java POSIX 权限路径、Linux 双用户整套托管与切回 validate 重启仍缺实机证据。 |
| R06 · 02、03、15、16 | 6db0c24。两端 Windows 临时专库经 service.ps1 -Json 对 check、db-inspect、db-validate、db-migrate、db-prepare、prepare、admin-init 逐一验证单行脱敏结果和初始化器 result.schema.json，含空库校验阻塞、首管 pending 和 ready。运行、登录、授权与撤权、退出及 stop 通过。PowerShell 5.1 另验 0、1、2。WSL 两套 service-contract.sh 用隔离替身验七项 --json 分派、噪声隔离及三种返回码。 | 无机器选项仍走真实终端。Linux 动作用替身验证分派，未连真实库。 |
| R07 · 01、15、16 | 41b8537。清理 STATUS 过时条目，两份声明统一指向 docs/startup.md。Java 原生包实际还缺少此文件，已补复制。check-native-guide.py 在 WSL 组装临时原生 tar 并按声明读出同版说明与 V4 审阅输入。Python 重新构建 production index，核对说明、004.sql、objects-004.json。 | Java 复用 Windows 构建的 JAR，跳过 Linux 依赖下载和编译。未发布，WSL 缺 Git，正式标签夹具未跑。 |
| R08 · 02、06、09、10 | 41b8537。Python 仅允许登记的额外历史 schema，含正反例。Java Windows 模拟 POM 变化，prepare、build、start 均在 Maven 调用前拒绝。旧版两端实测运行账号可插入成员 1 与角色 2 的关系，探测事务回滚。新增 4、004 约束后测试两个方向均触发 CheckViolation，完整对象清单在 PGlite 重建一致。 | 未采用改写原 SQL 的做法。历史数据冲突会阻塞升级，须受审处置。当前应用域只允许一种后端，额外历史域测试用只读目录替身，不伪造跨后端共存登记。 |
| 跨仓换行 · 01、07、18 | 41b8537。平台复现 Windows 派生项目共享函数体为 CRLF。本仓旧测试库只读对照为 LF。仅在 Java 执行共享 project-meta.sql 前规范 CRLF，隔离副本模拟 Windows 检出。check-meta-source.py 确认构建 JAR 内资源仍为 CRLF，实际 db-prepare 从空库首迁和另一个生产短任务空库的三个 pg_proc.prosrc 均与受审 LF 正文逐字相同。 | 未改共享 DDL、旧 Flyway 修订或已有库。历史等价换行识别由 Agent 侧处理，最终跨仓追加由平台复验。 |

两端在隔离副本复跑 Windows service.ps1 verify。Java 146 项含 6 跳过，无失败或错误，另跑 tests/ops/test_startup.py 2 通过，最终 JAR 与审阅资料逐件一致。Python 186 通过、18 跳过，模板 7 通过，ruff 与安装锁校验通过。Java 业务夹具还原后发现旧 Maven 输出保留测试脚本，已在本次隔离副本通过 service.ps1 clean 重新构建并核对 JAR。Python 配置字段白名单测试首次失败，补入三项通用配置名后复跑通过。

复现升级时先在隔离副本使用 52d510b 的服务和 business-fixture.py，运行分权 db-migrate 和 admin-init，再用 check-upgrade.py 的 before 核对。每步恢复本版受管文件并保留旧业务脚本，按顺序运行 upgrade-fixture.py 的 unchanged、rewrite、fail、compatible、narrow，每步均重新构建并运行 db-migrate。前两步预期写前拒绝，第三步用 check-upgrade.py failed 核对，最后两步分别核对 after 和 narrow。夹具只用于一次性测试库，不能用于已有环境。

三仓固定版本、真实 Agent 同库追加、模型与身份提供方、Redis、Oracle、完整生产托管和备份恢复证据由平台继续统筹。下表保留首次交审前的实际验证范围。

## 独立验证

| 范围 | 验证层与结果 | 尚缺的证据 |
| --- | --- | --- |
| A01、A11 安装与配置 | 初始化器解析五份声明。两组项目名身份检查。Windows 独立副本用项目安装入口，Java 缺安装、POM 改动、硬链接收据均拒绝，安装复跑与只读 check 成功。两应用进程与私有覆盖、芯境首访基础角色缺项测试通过 | 根命令跨仓全程，两平台真实项目复跑，容器内外配置一致性 |
| A02、A06 空库与首管 | Windows JDK 17、Python 3.13.9，在平台专属 PG17 临时库通过 service.ps1 prepare、移除一次性输入重跑 admin-init、start、登录、me、创建角色和成员、工装查询、越权拒绝、撤权即时生效、退出、会话失效和受控 stop。Java 使用数据库缓存。结构完成后独立恢复首管另有实测 | 多进程、断连、异常绑定、芯境并发首访，真实代理与外部身份方 |
| A03、A09 失败路径 | 无历史空库只读校验拒绝。两端分权运行连接与同名 peer 迁移连接在随机锁核验拒绝。仅回环临时转发至相同专库可通过。专用新库中增加未登记列或额外登记表后，两个服务的校验及准备均阻塞。内存空库重建结构清单与提交版本一致 | 扩展混入、完整历史篡改和失败矩阵、非空旧库体检及复杂定制联验。列清单覆盖类型、可空性、标识列、生成列和是否有默认值，未逐条比较约束表达式或默认表达式 |
| A04、A07 版本与权限 | Windows local 用分权的迁移和运行登录执行独立 db-migrate。Java Flyway 空库到 3，Python Alembic 到 003。重跑后只读校验、登录通过。两端派生副本增加单独业务流，校验拒绝旧版，升级后原首管保留，两份历史 ready。新增表可读与插入，无改删权，运行账号无建表或审计改写权限 | 跨发布框架增量、实际 Agent 同库追加、会话跨升级、生产备份恢复演练 |
| A05 一次性交接 | 在 Windows 执行构建 JAR 和 Python 隔离环境中的 production 非 Web 命令，未启动 Windows 生产服务。两端真实登录短任务和只读接收经本机回环转发成功。缺凭据、缺本次交接和旧交接重放拒绝。Python 初次任务完成迁移后交接超时，修复会话统计快照后同版重试成功 | Linux 两个 OS 用户、真实迁移作业与常驻容器的重启、可读文件与继承隔离，部署回退。短任务的验证不等同托管部署通过 |
| A07、A08、A10 宿主 | 用当前初始化器 wiring、组合锁、Agent 前端模块装配隔离副本。仅 API、轻量和侧栏代理及原首页保留检查通过。无助手和侧栏分别在 / 与 /sample/ 跑 1 和 5 项 Playwright，模拟接口覆盖缺模型、503、身份变化及断流。普通前端 Windows verify、production 构建与预算通过 | 固定版本的五组合、轻量三域和权限、真实模型对话，真实芯境、Redis、Oracle |
| 交付 | Windows Java verify 合计 146 项，6 跳过，无失败。Python 183 通过、18 跳过，模板 7 通过。前端 Vitest 161 通过。各自 Windows 控制器 21 通过。WSL 两后端 Linux 控制契约和发布 Compose config 通过，Java runtime-contract 通过。最终 Java JAR 与审阅资料逐文件对照。Python index 和 Linux cp313 wheels 均构建，缓存 Python 3.13 镜像禁网从 30 个 wheel 安装并导入迁移和驱动，临时容器已清理 | WSL 缺 Git，两端各 7 项发布夹具跳过。未从正式标签发布或运行完整应用镜像。全量 verify 在最后漂移修订前，修订后只复测对应真实拒绝、正常校验、交接及打包输入，Python 用最终 index 对照 |

## 复验入口

- 仅在隔离副本运行各模板的 install、check、verify 和 build。维护仓布局共享 standards，独立项目按初始化指南复制并调整引用。不要用已有环境或私有配置。Java 的 tests/ops/test_startup.py 与 Python 的 tests/unit/test_startup_configuration.py 另验配置覆盖。
- 本目录测试工具不进入产物。check-database.py 接收临时模板目录、专库 JSON 文件路径、动作和预期退出码。使用测试环境的 Python 3.13 解释器，目录需已按各自锁安装并构建。仅给全新一次性专库加 --bind --login --management 运行 prepare。分权 db-migrate 用 --runtime --migration-file 指向平台单独提供的任务文件。禁止将登录信息放在命令行。
- business-fixture.py 仅在本仓隔离副本附加一版业务迁移，Java 需重构建。check-handoff.py 接收相同目录及专库文件路径，另从同目录读取配套迁移文件。首次成功后加 --forward 走回环转发。check-drift.py 仅用于指定前缀的全新测试库，刻意增加一个未登记对象或列。数据库及账号由平台统一清理。
- check-shapes.mjs 接受外部 PGlite 0.6.4 模块路径，默认内存复建并比对，只有修订审定后才用 --write 重建。host-fixture.py 读取两个相邻工作树，在已新建的 .codex-temp 下使用全新的临时子目录。已装配侧栏用 PLAYWRIGHT_AGENT_DRAWER=1 运行 tests/e2e/agent-drawer.spec.ts。其他测试证据及限制见各工单 Comments。
