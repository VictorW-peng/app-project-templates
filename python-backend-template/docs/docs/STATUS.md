# python-backend-template 当前状态

更新日期 2026-12-30。

## 当前实现

- [首次启动与交付](../startup.md)在首次核准和 `db-inspect` 时优先显示配置生效的连接入口，另行标明与入口不同的 PostgreSQL 服务端地址。首位管理员密码输入前展示要求，校验失败仅重问密码。文件和机器调用不重问。密码规则与目标绑定不变。
- Windows 离线 `verify` 通过，198 项通过、18 项跳过，模板测试 7 项和控制脚本 21 项通过。独立终端实测密码过短、过长后重输成功，保留管理员用户名和显示名称。地址显示和绑定使用模拟路由验证，本轮未连接真实数据库。

- [首次启动与交付](../startup.md)使用 v2 单账号登记。2026-12-29 Windows verify 189 通过、18 跳过，模板 7 通过。PG17 专库实测空库与预建 app、首管、只读绑定并发、错误目标拒绝。纯注入和指定文件均经真实登录、Cookie 子路径、me、退出和撤销测试。index 原生包无私有文件。Linux 完整镜像、wheels、发布和托管待验。

- [芯境首跳](../guide.md#按需接入芯境)默认未接。选配支持登记待授权、免密码开通、核实关联、预关联和基础角色准入。独立 `--scope xinjing` 导出两条路径三个操作，基础契约不变。两种数据库均有可选增量输入，代理和真实环境需独立联验。

- 定位为纯后端源码模板：FastAPI 应用后端基座，与 react-frontend-template 组合构成完整 Web 应用，也可独立派生为业务后端服务。原全栈脚手架的前端部分已拆分，本模板不再包含任何前端内容。
- [公共认证契约](../../../standards/auth-contract.md)下的四个操作为 login、me、logout、password。登录只接受账号和密码，网页签发同源 Cookie，API 返回 Bearer。默认固定 72 小时，逐次复核成员、会话版本和当前授权。保留健康检查、调度、local 运行时状态演示与可观测性。
- 提供成员、角色与权限管理 9 项操作和只读工装台账。变更和成功审计共用事务。专库用 prepare 完成结构与唯一首管，外管保留 [DBA 流程](../database/README.md)。按[指南](../guide.md)配置并用 `--scope application` 导出 React 所需的 12 条路径和 14 个操作。
- 每次登录独立生成非凭据 UUIDv4 引用。[助手复核](../guide.md#按需接入助手)默认关闭，启用后仅开放内部解析、决定和在用工装查询，按原登录复核当前权限。网页与内部查询共用结构化台账。
- 服务端口 15012；包名与服务名标识为 `python-backend-template`，指标命名空间 `python_react_template` 保持为派生时需替换的模板标识；公开本机配置示例使用 `python_backend_template_local`，派生时按目标专库配置。
- 新版 PostgreSQL 受控执行 Alembic 修订。startup.json 声明，.env.example 仅作示例，Windows 使用 .venv-windows/。
- `tests-template/` 维护模板自身契约测试（目录结构、旧标识清零、模板边界），不进入目标业务项目。

- Linux、Windows 分别使用 service.sh、service.ps1。生产使用 Linux 原生包或容器，纯进程注入或由 APP_ENV_FILE 选择组件专用的只读文件。

## 最近验证

- v2 独立源码已通过本机就绪检查。派生工程在 Windows 和 WSL 使用 PostgreSQL 完成源码启动及登录，Windows 另验浏览器子路径登录和重启后账号复用。
- 2026-12-30，基于 `b60802d` 修复 `scripts/start.sh` 中两处 `printf '%s\\n'` 为 `printf '%s\n'`（核查本模板其余 `.sh` 入口无同类缺陷），并同步修正 `tests/ops/service-contract.sh` 中与 `check local --json` 矛盾的 `reject check local` 为 `reject check invalid`。WSL CentOS 10 执行 `sh -n scripts/start.sh`、`bash -n tests/ops/service-contract.sh` 与 `bash tests/ops/service-contract.sh` 全部通过（`Linux control contracts passed.`），Windows `tests-template/test_template_contract.py` 6 项通过，LF 行尾核验通过。本轮未连接真实数据库或启动容器/常驻服务。

- 2026-12-30，独立源码新增 `update [local]` 并补齐已有三套环境文件时 `start`/`run local` 的安全同步（单一声明驱动 `scripts/setup_local.py`，五模板字节一致），复用 `Assert-PythonReady`/`python_ready` 在锁文件未变时跳过重装且不触发多余 `prepare`。Windows 离线实测引擎同步 8 项 + 原有首次引导 4 项、依赖跳过/重装、PowerShell 5.1/7 与 Git Bash `tests/ops/setup_launcher.py` 3 组、Windows 控制脚本 21 项及模板契约 6 项均通过；WSL CentOS 10 通过 `tests/ops/setup_launcher.py bash` 与 Linux 依赖跳过回归（既有 `scripts/start.sh` 在 CentOS 10 `/bin/sh` 下的预存 `\\n` 导致 `service-contract.sh` 失败，已于上条修复复验）。未连接数据库、未执行真实 `uv` 安装或启动常驻服务。

- 2026-12-29，独立源码新增 `setup [local]`，首次 `start` 或 `run` 可在加锁前继续本地初始化。Windows PowerShell 5.1、PowerShell 7 和 Git Bash 的 `tests/ops/setup_launcher.py` 均通过，使用隔离副本、模拟引擎与控制器终点，覆盖失败阻断、成功续行和跳过条件。隔离模板契约 7 项通过。本轮未在原生 Linux 验证，真实安装与启动由平台联验。

- 2026-12-29，PG17 外管库实际首管与登录、模拟对端业务域双序和漂移拒绝通过。另验业务必填、仅 local 开发容器改写文件回环地址、无 build.env 的默认与显式 production 构建（index）。真实 Agent 新版组合待验。

- 平台联验 4f4d4b3 配套 Agent 7efc800，两种登记顺序、首管、只读重启、HTTP 登录与无模型分支通过。后续提交须重跑最终组合。

- 2026-12-28，Windows 隔离副本对 PostgreSQL 17 专库只读检查空库成功，校验因缺版本拒绝，未创建对象。

- 2026-12-28，Windows 隔离副本按 Python 3.13.9 和锁安装，配置测试 16 项通过，覆盖私有连接特殊字符及来源顺序。两个项目名的声明与派生锚点通过检查。

- 第六批开发 Compose 单独选择 [development 阶段](../guide.md#6-容器与发布)，默认构建保留 production 预检。Windows 43 项模板、配置及交付检查通过，离线复核 check_config 和应用装配。WSL CentOS 10 通过 Linux 控制脚本及容器入口替身测试。本轮未启动容器、HTTP 服务或数据库。

- 2026-12-27 在 Windows 执行 `.\service.ps1 verify`，控制契约 21 项、依赖锁检查、Ruff 和模板契约 7 项通过。pytest 通过 172 项，跳过 18 项 Linux 脚本和发布测试。TestClient、可控时钟和事务替身覆盖管理目标 ID、空正文退出、请求 ID、换人、撤销、授权、并发改密和审计回滚。服务间测试覆盖三项操作、四类目标、六种错误以及决定后撤权。应用导出与 React 快照的操作、响应引用、状态码和 26 个模型的字段及必填项一致。
- 芯境复审回归确认待授权关联失败只记已核记录，成功审计记录实际成员。首跳和预关联按 1024 个 UTF-8 字节校验主体，核对已有记录保留原文。定向芯境和导出测试 19 项通过，全量验证另含 4001 字节主体反例。
- 芯境、认证、双库 SQL 和导出定向 57 项通过。用临时测试密钥验证首访、主体错配、并发确认、旧次隔离、受限登录和 8192 字符边界。选配导出与 Java 的三个操作 ID、状态集合及九个共用模型的字段和必填项一致。
- 授权查询同时复核原登录、成员版本和有效权限。双线程测试中，原登录退出后才授予的权限无法用于该次登录的工具决定、复用或取数。另一有效登录仍可使用新权限。

## 既有交付链路验证（本轮未重跑）
- Windows 原生隔离副本，Python 3.13.9、uv 0.9.26。使用 `.\service.ps1 install`、`verify`、`build production`。控制器契约 21 项通过，Ruff 通过，pytest 80 项通过，18 项 Linux 及发布专项跳过，模板契约 6 项通过。index 和 wheels 模式均成功，后者收集 26 个 Linux x86_64 运行依赖包。
- WSL CentOS 10 下，Linux 控制器契约与 Compose 配置通过。独立导出 Docker 构建上下文，确认仅包含锁定元数据、必要脚本、生产默认配置、Python 源码和应用 SQL。
- Linux 隔离容器使用 Python 3.13.18、uv 0.9.26。锁定依赖离线安装后，通过 `bash service.sh verify`、index 构建与清理检查。控制器契约和 Ruff 通过，pytest 通过 91 项，当时因容器未装 Git 跳过 5 项发布专项，另有 6 项模板契约通过。
- 在禁用网络的 Linux 容器复制 Windows 生成的 wheels 产物，执行 `bash service.sh install production` 成功。确认生产预检拒绝模板口令。
- WSL CentOS 10 使用 Git 2.52.0 单独运行 7 项 Linux 发布契约，全部通过。从临时业务仓的 v1.0.0 标签生成正式 source 包（后端 index），检查发布清单、运行入口、配置与依赖锁通过。
- 后端运行镜像构建通过。从临时业务标签发布镜像归档和 Compose 目录，`prepare --load` 成功，`check` 拒绝未配置的生产环境。用断网容器验证生产预检拒绝占位凭据。关闭调度后将连接指向容器内不可达的回环端口，应用监听 0.0.0.0:15012，/health/liveness 返回 200，/health/readiness 返回 503。

## 待办与边界

- Oracle 和外管模式继续使用 DBA 手册。生产 PostgreSQL 托管和备份恢复仍需实测。

- 真实 Oracle、外管 DBA 输入、首管并发及生产回滚仍需专项验证。前端类型重新生成后的完整浏览器回归、业务助手与真实模型联调、生产代理隔离和正式版本切换另验。多实例部署前需指定调度实例。
