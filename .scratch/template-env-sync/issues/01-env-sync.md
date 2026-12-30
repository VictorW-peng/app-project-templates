Status: ready-for-agent
Blocked by: None

# 01 五模板本地环境安全同步与 update 入口

## 目标

- 升级单一实现 `scripts/setup_local.py`（`setup` / `launch` / `update` 三阶段，纯 Python 3.13 标准库，无跨语言指纹逻辑）并同步至五套独立模板，供 Agent 仓直接复用。
- 五套模板的 `service.ps1` 与 `service.sh` 新增 `update [local]`，并简化 `start`/`run local` 独立源码入口为统一调用 `launch`。
- 五套模板的 `scripts/windows/project.ps1` 与 `scripts/linux/project.sh`（及 `java-service-template` `toolchain.sh`）在 `SETUP_LOCAL_UPDATE=1` 下复用各自现有依赖检查，依赖未变化时跳过重装并保留 Java 快速 JAR 复用与 Python 服务 `cli` 模式。
- 补充针对性离线与跨 Shell 回归（引擎测试、15 组启动器接线测试、依赖跳过/重装验证与模板契约测试），同步更新各模板使用与状态文档。

## 验收项

- [x] A1–A3　引擎单测覆盖三套环境补齐、原文件/注释/空值/口令/自定义与过期项保留、进程隔离、`local` 编辑不泄漏至 `test`/`production`、`renamed_from` 提示与冲突拒绝、未知旧键键名提示、禁止键（不猜连接串）/重复/语法/链接/Git 保护与幂等。
- [x] A4–A5　状态机与跨 Shell 测试覆盖 `update` 首次与已齐全路径（`pending` 与 `prepare` 边界）、`SETUP_LOCAL_UPDATE=1` 跳过未变化依赖重装及变化后重装、Java JAR 复用保留，以及外部文件/已装配项目/部署目录/`restart`/`test`/`production` 跳过。

## Comments

2026-12-30，已完成单一 `scripts/setup_local.py` 升级（SHA-256 `1EAABB4F19EDCB14E68508D0235E1DC03BCCACF7951339378AD54C853CE69C88`，已同步五份并交付协调者复用）、五套模板双端 `service.ps1`/`service.sh` 与依赖适配器改造、15 组 Windows/Git Bash + 5 组 WSL CentOS 10 启动器接线验证及全套离线聚焦实测。详细命令、结果与未验项见 [verification.md](../verification.md)。
