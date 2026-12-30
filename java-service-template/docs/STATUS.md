# 当前状态

2026-12-30，源码和 Docker 构建默认通过阿里云 HTTPS 镜像下载 Maven Central 依赖。Windows JDK 17 上执行 `./service.ps1 verify`，控制脚本 28 项和 Java 测试 7 项通过。WSL CentOS 10 生产镜像构建通过。

2026-12-30，独立源码新增 `update [local]` 并补齐已有三套环境文件时 `start`/`run local` 的安全同步（单一声明驱动 `scripts/setup_local.py`，五模板字节一致），`install` 补充记录 `maven-inputs` 供 `update` 在输入未变时跳过重装并保留快速 JAR 复用。Windows 离线实测引擎同步 8 项 + 原有首次引导 4 项、依赖跳过与 JAR 收据保留、PowerShell 5.1/7 与 Git Bash `tests/ops/setup_launcher.py` 3 组、Windows 控制脚本 28 项均通过；WSL CentOS 10 通过 `tests/ops/setup_launcher.py bash`、`tests/ops/service-contract.sh`、`tests/ops/jar-reuse.sh`、`tests/clean-contract.sh` 与 Linux 依赖跳过回归。未执行真实 Maven 联网下载或启动常驻服务。

2026-12-30，local、test 启动复用未变化的 JAR。Windows PowerShell 5.1 与 7 都通过离线 `verify`，控制器 28 项、Java 7 项通过。隔离工程实测重复启动保留 PID，仅改运行配置重启复用 JAR，改源码、改 POM、删除 JAR 后重建，`/health` 均返回 200。WSL CentOS10 通过 Bash 替身回归，覆盖初始化器改名工程，未在 Linux 上运行真实 JVM。

2026-12-29，独立源码新增 `setup [local]`，首次 `start` 或 `run` 可在加锁前继续本地初始化。Windows PowerShell 5.1、PowerShell 7 和 Git Bash 的 `tests/ops/setup_launcher.py` 均通过，使用隔离副本、模拟引擎与控制器终点，覆盖失败阻断、成功续行和跳过条件。本轮未在原生 Linux 验证，真实安装与启动由平台联验。

环境 v2 使用 startup.json 和独立环境文件，支持开发探针与纯注入部署。

容器入口按 APP_ENV 选择环境，默认 production。Git Bash 运行 tests/runtime-contract.sh 通过。待验 Linux 标签打包、镜像各层扫描、Compose 与派生组合。

2026-12-29 Windows 运行控制器身份与清理回归，21 项通过。状态和启动入口仅清理确认已退出的记录，身份冲突停止处理。镜像层和 Linux 托管待验。
