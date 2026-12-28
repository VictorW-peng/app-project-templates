# 交审前自测记录

2026-12-29，应用模板工作树 feat/project-startup。规格、设计和 18 张工单的批准记录在同目录。只记录本仓自测，不代表独立评审、正式发布或三仓验收。平台负责锁定三仓版本及后续联验。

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
