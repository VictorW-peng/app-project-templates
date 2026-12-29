# 当前状态

2026-12-29，独立源码新增 `setup [local]`，首次 `start` 或 `run` 可在加锁前继续本地初始化。Windows PowerShell 5.1、PowerShell 7 和 Git Bash 的 `tests/ops/setup_launcher.py` 均通过，使用隔离副本、模拟引擎与控制器终点，覆盖失败阻断、成功续行和跳过条件。本轮未在原生 Linux 验证，真实安装与启动由平台联验。

环境 v2 使用 startup.json 和独立环境文件，支持开发探针与纯注入部署。

Windows 原生 ./service.ps1 verify 通过，控制器 21 项通过。Java 7 项通过，另验 JAR 只读监听参数、不同工作目录、业务必填与显式空值传递。

容器入口按 APP_ENV 选择环境，默认 production。Git Bash 运行 tests/runtime-contract.sh 通过。待验 Linux 标签打包、镜像各层扫描、Compose 与派生组合。

2026-12-29 Windows 运行控制器身份与清理回归，21 项通过。状态和启动入口仅清理确认已退出的记录，身份冲突停止处理。镜像层和 Linux 托管待验。
