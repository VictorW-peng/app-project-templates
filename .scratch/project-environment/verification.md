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
