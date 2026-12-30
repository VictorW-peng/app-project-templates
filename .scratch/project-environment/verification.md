# 项目环境 v2 验证记录

2026-12-29，应用模板从 d7f9626 开始，接口依据平台 7b3fbe6。规格、设计和拆单经平台负责人核对。本记录区分模板验证与平台组合验收，正式独立评审另由平台安排。各工单保留原状态。

## 运行和构建

在各工程目录运行 Windows 原生 `./service.ps1 verify`，五套控制器的启停、冲突、PID 与清理用例各 21 项通过。具体见 [03](issues/03-java-service.md)、[04](issues/04-python-service.md)、[05](issues/05-react.md)、[06](issues/06-java-config.md)、[07](issues/07-python-config.md)。

| 工程 | 本轮证据 |
| --- | --- |
| Java 独立服务 | 6 项通过，另验 JAR 只读监听参数和 Git Bash 的 tests/runtime-contract.sh |
| Python 独立服务 | 17 项通过、11 项跳过，含 HTTP、CLI 和模拟归档 |
| React | api:check、typecheck、lint、lint:styles、npm test 通过，Node 测试 71 项、Vitest 161 项。生产构建分别验证根路径和 /tools/，检查预算与注入标记。Playwright 的 deployment-paths、host 共 3 项通过，使用真实 Vite 和模拟后端 |
| Java 后端 | JDK 17 构建、verify，Surefire 共 147 项、6 项跳过，零失败。另验 tests/ops/test_startup.py 与 Git Bash 的 tests/runtime-contract.sh |
| Python 后端 | 187 项通过、18 项跳过，另有模板用例 7 项通过，production 使用 index 模式构建 |

## 验收面与缺口

下列检查脚本均在本目录。数据库脚本只用于本轮获准、可丢弃的回环专库，由测试进程从平台分配的单库文件读取连接，不能改指其他库。登录脚本仅对新专库运行，临时管理员口令不保留。

- **A1、R2-3**　构建 Java 后端 JAR 与 Python 后端 index 目录后运行 [check_delivery.py](check_delivery.py)，3 项通过。对照 DBA 导出、原生制品、五模板源码过滤以及后端工程和发布目录的常驻、外部文件、可写准备 Compose。43 个受管 Shell 脚本通过 Git Bash 语法检查。本机无 Docker 命令，未做实镜像构建、逐层扫描、容器挂载、Linux 标签归档、Nginx、wheels 和 systemd 重启。
- **A2、R2-2、R2-3**　[check_protocol.py](check_protocol.py) 在 PG17.12 的 app_proto 上执行两种后端各两种登记顺序，核对 50 项目录、四表列、三函数和拒绝用例，逐次回滚。包括同名约束定义改变的拒绝。此处只验证 SQL 协议。
- **A2、A3、R2-1、R2-2**　[check_database.py](check_database.py) 覆盖 app_java、app_python、app_presetj、app_presetp、app_autoj、app_autop。实测未批准拒绝、未绑定不可写、首迁、预建 app、首管幂等、同库恢复、已绑定只读文件并发 auto、validate、disabled、错误版本、标识与路由。test、production 仅在隔离库执行短动作，未启动生产服务。只读文件与重建绑定不能复现 Linux 只读挂载或真实断电。完整终端核准与取消、克隆、真实网络断连和首管中途退出仍需专项联验。
- **A4、A6、R2-4**　[check_login.py](check_login.py) 在独立副本及动态回环端口实测 app_loginj、app_loginp，纯进程和显式文件两轮启动，核对三头、登录、子路径 Cookie、me、注销、撤销与日志脱敏。Java HTTP 实测使用 PATH 上的 JDK 21，已清理启动器遗留的两个测试进程和目录，脚本已改为直接使用 JAVA_HOME。未以 JDK 17 重跑登录。真实 Oracle、TLS 服务端、IDE 进程接管和原生与容器切换待验。
- **A5、A7**　[check_contract.py](check_contract.py) 两项通过。核对五份声明的公开样例、实际索引和 Git 忽略、LF、两后端独立副本。用初始化器 project_init.startup_contract.load 和 parse_env 读取五份声明并比对样例。未修改已发布修订。派生、升级、跨克隆同步、Git 故障与历史检查由平台和初始化器组合验收。

## 代码复查和跨仓证据

- 按数据库写入边界复查，补足同名异义约束和对端未知修订的拒绝。cf4e424 引入审核清单与目录核对。两后端各自携带静态副本，参考 Agent 84a0e92，未改变 v2 SQL 接口。后续新增合法修订需同步审核清单。
- 按启动与交付路径复查，修复控制器失效记录、校验入口与进程默认值差异、连接字段注入和根开发 Compose。b6f49ae 提供 React development、非特权缓存目录、默认生产 Nginx 及独立 Java 环境选择。2c422e2 补测 Vite 直接处理 public 目录的路径，模拟嵌套环境文件时原先未拒绝。修复后两种入口均在公开资源扫描阶段拒绝私有文件及链接。
- 平台提供的早期组合实测为 Java 3782c5d 配 Agent 84a0e92、Python 4f4d4b3 配 Agent 7efc800。平台反馈通过双序同库追加、首管幂等、只读重启、登录、三头和无模型 401/503。目录收紧后的固定版与最新 Agent、初始化器组合仍需平台复验。上述本仓测试没有覆盖该组合。

## 首轮修复与复验入口

以下为实施方在 f3de5ad 基础上的回归记录。[首轮原文](review.md)保留原结论，编号交原评审增量复验。各脚本使用隔离副本或平台指定的 PG17 专库。数据库写入用例只适用于对应的新夹具。

| 编号与提交 | 变更与实测边界 |
| --- | --- |
| R01 c2133a2 | [登录回归](check_login.py)先在专库建立基线，再向应用域加入外管表。内置模式拒绝漂移，disabled 拒绝 db-migrate，允许只读探查、核验及持锁开通首管。Java 先 admin-init，Python 先 prepare，重试幂等。两端从待开通转为可用，仍明确版本未经内置验证。每端分别以纯注入和指定文件在回环冷启，实测三头、登录、子路径 Cookie、me、退出和撤销，Java 使用 JDK 17。按平台 115bde5，validate 仅在准备动作完整只读核验后恢复已批准目标缺失的 database_id，普通启动及 db-validate 不写回。此处实联在后续输出标记调整与其余修复之前。 |
| R02 9c27b5a | 两端独立发布默认空的 agent-business.json。只有随代码审核的域名、修订、框架依赖与对象目录一致才接受已登记业务域，空预留另查 approved_empty_schemas。[双序回归](check_peer.py)用真实 JAR 与 Python 命令分别验证应用先行、对端先行，四个 PG17 库均保持同一项目绑定。未授权、未知表和历史漂移均被拒绝。对端目录由测试构造，未运行 Agent。 |
| R03 1aa0fca | [导出回归](check_delivery.py)复现缺少 build.env 时 git archive 退出 128，修复后 4 项通过，含两套隔离仓临时标签导出。移开可选文件时 React 默认与 /tools/ 生产构建通过预算，Python 后端 index 默认与显式 production 构建通过。已恢复原文件。 |
| R04 36a2baa | Java 后端三个入口复用 JAR --listener。源码初次安装增加打包，清理后须先 build。Windows tests/ops/test_startup.py 两项、Git Bash tests/runtime-contract.sh 与 [配置用例](check_inputs.py)覆盖派生身份和端口、具体内网地址、缺失 REDIS_HOST 及业务输入。真实 Linux 服务控制与首次联网安装待验。 |
| R05 79f283d、36a2baa | 五端合并框架与业务声明，按条件检查阻塞项和生产延迟项，首管独立。平台 115bde5 的普通未知键忽略规则与保留键拒绝规则分开处理。[配置用例](check_inputs.py)两项覆盖四端加载器和 Vite 实例，前端 proxy-declarations.test.mjs 10 项通过。Nginx 空值、保留键和必填检查改动尚未实跑 jq。 |
| R06 030ba39、36a2baa | [Windows 回归](check_windows.py)在 PowerShell 5.1、7 上覆盖五工程显式空 APP_ENV，共 10 例均退出 2。5.1 父进程经控制器到五个替身服务保留三个显式空值。 |
| R07 cfab952 | Java 与 Python 配置测试覆盖仅 local 开发容器改写来自文件、未被进程覆盖的回环地址。test 和 production 保持原值。Vite 外部文件指定 /tools/、进程显式置空代理目标时真实健康探测通过。 |
| R08 a701fa5、36a2baa | 修正受影响复制清单、示例库名与运行指引，复查旧文案及相对链接。 |
| R09 79f283d | 两个 Java 工程按类文件位置限定查找组件根，ComponentRootTest 和不同工作目录 JAR 监听测试通过。 |
| R10 290376a | [协议回归](check_protocol.py)先复现意外列授权被接受，再用 PG17 回滚事务验证四种登记顺序、列与公共授权、函数 STRICT 漂移拒绝。 |

Windows 五工程分别运行 `./service.ps1 verify`，控制器各 21 项通过。Java 后端 142 通过、6 跳过，独立服务 7 通过。Python 后端 189 通过、18 跳过，模板 7 通过，独立服务 17 通过、11 跳过。React 的 API、类型、代码与样式通过，Node 72 项、Vitest 161 项通过。另跑 Playwright 子路径与宿主 3 项，登录使用模拟接口。[声明校验](check_contract.py)两项及 43 个受跟踪 Shell 脚本的 Git Bash 语法检查通过。

- R11 待验。本机未提供 Docker 和 jq。本轮没有执行 Linux 镜像与分层扫描、Nginx 运行时、真实 Compose、systemd、wheels 收集和正式发布。临时标签仅用于测试导出。
- R12 分版本记录。平台计划第八节记录应用 b6f49ae 配 Agent 6bf1c34 的 PG17 双序新库与原库复验，初始化器 fedca29 的 Java 17 组合及 ec1d43d 配应用 f3de5ad 和 Agent 6bf1c34 的 Python 与轻量组合，覆盖 HTTP、浏览器、无模型及生命周期场景。这些证据早于本轮修复。修复后的分项验证见下节。

## 第二轮复审后的平台证据补录

以下依据父仓 `docs/workflows/project-environment.md` 第八节的三次提交整理。数据库均为 PostgreSQL 17.12 隔离专库。各行仅覆盖所列版本和路径，未在本仓重跑。

| 父仓提交 | 受验版本 | 平台实测与范围 |
| --- | --- | --- |
| `92412b1` | 应用 `79f283d` 的 Python 后端、Agent `df15655` | 两个新库由实际数据库所有者（`datdba`）预建 `app`、`agentscope`、`agent_app` 并向应用账号授予使用和创建权限。两种接入顺序均先拒绝未批准的对端空域，文件核准后共用账号和库标识，重复首管和只读绑定下再次准备通过，属主不变。未依赖 `pg_database_owner`。到 `1fc0f36` 为止该后端仅有文档变化。 |
| `92412b1` | 同上，另用 Agent `4e9e579` 的 v1 SQL 建立旧登记 | 独立库的项目、环境和库名均匹配。两端的 `db-prepare` 和 `db-validate` 共四次均拒绝，登记表、命名空间、元数据对象、函数正文与本地批准文件未变。只模拟旧登记，未接管存量库。 |
| `faf981e` | 应用 `1fc0f36` 的 Python 后端、Agent `df15655` | 强制 TLS 时，两端均拒绝不受信证书，空库未创建 `project_meta`，目标未获标识。换受信证书后 `verify-full` 准备和校验、`verify-ca` 校验通过，绑定后换回错误证书仍拒绝。重复首管与只读绑定再次准备通过。仅用回环地址和隔离证书，未覆盖异机网络、托管证书或 Java JDBC。 |
| `255b554` | 应用 `1fc0f36`、Agent `df15655` | Agent 先在两个新库各登记两域，Java 17 和 Python 后端分别追加应用域。交叉校验、账号和库标识一致、三域修订就绪、首管幂等与只读目标再次准备通过。使用模板提交导出、预先批准的目标和服务短动作。 |
| `255b554` | 初始化器 `41b847b`、应用 `1fc0f36`、Agent `df15655` | Windows Python 3.13.9 生成十组项目，包括 React 搭配 Java 或 Python 及各自带 Agent 的四组、轻量应用、纯前端、两种平铺独立服务、独立算法和独立 Agent。逐组件核对三套私有文件、项目名与角色、Git 忽略、索引、历史及工作树，测试和生产文件未带入本地密码或令牌。仅用本地提交，未发布。 |
| `255b554` | 同上，五种前后端组合 | WSL 下合并开发、准备和生产 Compose 配置，确认各服务私有文件只读、目标仅准备阶段可写、进程显式空值与远端地址保留。两组独立后端带 Agent 的项目另验桥接地址仅来自文件。未构建或启动业务镜像。 |

R11、R12 仍有待验项。配置合并不能证明 Linux 镜像、Nginx、托管或发布可用。短动作与生成检查未覆盖修复后三仓固定版本的完整启动和登录、真实自定义业务域、Oracle、交互确认与取消、故障中断、克隆误接及升级。

## 本机开发验收

2026-12-30，用户确认本轮按业务开发可用范围结束。工单的勾选项记录有实测依据的结果，原始测试设计保留用于追溯。本次未覆盖的场景不作通过结论。

初始化器 `374aa5e`、应用模板 `7ddcabd`、Agent `c4bcaef` 生成五种网页组合。在 Windows 上使用独立 PostgreSQL 17.12 专库，五组均通过首次启动、浏览器登录、重复启动复用进程和停服后重启。三组带 Agent 的工程验证了缺模型时禁止发送。

WSL 使用同一初始化器和应用模板，Agent 换为只补文档的 `c14f0cf`。五组工程通过源码启动、HTTP 登录及重复启动。停服后根命令误报端口冲突的问题另在初始化器 `6075619` 修复，回归使用回环 HTTP 探针，未重跑五组全流程。

五套模板的原生检查、两个后端的专库迁移与登录、前端子路径构建及浏览器结果见本文件前文。`39fcdc9` 在 Windows 的独立工作区完成五个组件配置生成和实际启动，健康接口或首页返回 HTTP 200。`a40a8bc` 汇总了配置更新入口与脚本验证。后续 `859f939` 单独调整两个 Java 模板的 Maven 镜像源，验证记录在各自的 STATUS 文档。这些版本没有合并计算测试数量。

平台原始记录见[跨仓组合](https://github.com/VictorW-peng/ai-agent-platform/blob/7cc36614600cab2e11c3cccc2d7c35bcd0bd6cb1/docs/workflows/project-environment.md#三仓集成复验)、[WSL 源码运行](https://github.com/VictorW-peng/ai-agent-platform/blob/7cc36614600cab2e11c3cccc2d7c35bcd0bd6cb1/docs/workflows/project-environment.md#本机-linux-复验)和[模板入口](https://github.com/VictorW-peng/ai-agent-platform/blob/7cc36614600cab2e11c3cccc2d7c35bcd0bd6cb1/docs/workflows/project-environment.md#独立模板更新与-agent-联调)。

## 后续专项

- [ ] R11　Java、Python 与前端正式交付仍需按目标环境验证镜像各层、离线包、只读绑定重启和系统服务托管。
- [ ] R12　五组本机运行已有证据。真实内网交互、同名异库与断连恢复、双向自定义业务域、完整证书及 Oracle 环境、跨版升级均不据此判定通过。
