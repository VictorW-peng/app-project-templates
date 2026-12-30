# 当前状态

2026-12-30，独立源码新增 `update [local]` 并补齐已有三套环境文件时 `start`/`run local` 的安全同步（单一声明驱动 `scripts/setup_local.py`，五模板字节一致），`SETUP_LOCAL_UPDATE=1` 复用 `Assert-PythonReady`/`python_ready` 跳过未变化依赖重装并保留已有 HTTP/CLI 安装模式。Windows 离线实测引擎同步 8 项 + 原有首次引导 4 项、依赖跳过与 CLI 模式保留、PowerShell 5.1/7 与 Git Bash `tests/ops/setup_launcher.py` 3 组、Windows 控制脚本 21 项均通过；WSL CentOS 10 通过 `tests/ops/setup_launcher.py bash`、`tests/ops/service-contract.sh` 与 Linux 依赖跳过回归。未执行真实 `uv` 安装或启动常驻服务。

2026-12-29，独立源码新增 `setup [local]`，首次 `start` 或 `run` 可在加锁前继续本地初始化。Windows PowerShell 5.1、PowerShell 7 和 Git Bash 的 `tests/ops/setup_launcher.py` 均通过，使用隔离副本、模拟引擎与控制器终点，覆盖失败阻断、成功续行和跳过条件。本轮未在原生 Linux 验证，真实安装与启动由平台联验。

环境 v2 使用 startup.json 和独立环境文件，支持开发探针与纯注入部署。

Windows 原生 ./service.ps1 verify 通过，控制器 21 项通过。Python 17 项通过、11 项跳过，包含 CLI、开发和生产探针及假私有文件归档排除。另验业务必填、生产延迟必填与显式空值传递。

待验 Linux 标签打包、镜像各层扫描、Compose 与派生组合。

2026-12-29 Windows 运行控制器身份与清理回归，21 项通过。状态和启动入口仅清理确认已退出的记录，身份冲突停止处理。镜像层和 Linux 托管待验。
