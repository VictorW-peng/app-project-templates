Status: ready-for-agent

# 独立模板本地环境同步与 update 入口

基于 `6c6e804` 在五个独立模板的原生 Windows（`service.ps1`）与 Bash（`service.sh`）补齐 `update [local]`，并在已有三套私有环境文件时使 `start local` / `run local` 执行安全补齐与校验。统一复用单一声明驱动实现 `scripts/setup_local.py`（Python 3.13 标准库，五份字节一致，同步适配 Agent 仓复用）。

- [x] A1　`service.ps1` 与 `service.sh` 新增 `update [local]`，仅接受独立 Git 源码的 `local` 环境，拒绝非 `local`、冲突/空 `APP_ENV`、`APP_ENV_FILE`、一次性凭据与已装配项目；`start local` / `run local` 在独立 Git 检出下统一进入 `scripts/setup_local.py launch`，引擎内一次性判断三文件齐全且无 `.startup/setup-local.pending` 时走轻量同步路径（不重装、不跑 `prepare`）。
- [x] A2　三套环境（`.env.local`、`.env.test`、`.env.production`）对照 `startup.json`（`inputs` + `business_inputs`）安全补齐新增/缺失默认值、按 `when.environment` 过滤的环境注释槽位及缺文件；保留原文件换行、注释、显式值、显式空值、用户自定义键、过期项与口令；绝不把进程值落盘，绝不把 `local` 的交互输入或随机密钥写入 `.env.test`/`.env.production`；重复执行幂等。
- [x] A3　`renamed_from` 旧键与未在当前环境声明的未知旧键保留原项并仅按名称脱敏提示；禁止键（`APP_ENV`、`APP_ENV_FILE`、一次性凭据、`DATABASE_URL`、`DATABASE__URL`、`POSTGRESQL_DATABASE_URL`）、重复键、新旧键冲突、语法/编码错误、链接及 Git 跟踪/未忽略/不可用均在写前拒绝并给出脱敏修复指引（绝不自动解析或猜测连接串）。
- [x] A4　`update [local]` 不连库、不起服、不 `git pull`、不升级依赖锁；通过现有 `install` 入口（透传 `SETUP_LOCAL_UPDATE=1`）复用各模板已有依赖就绪检查尽量跳过重装，并保留 Java 快速 JAR 复用与 Python 服务 CLI 模式；已有三文件且无 `pending` 时不创建 `pending`（避免下次启动重跑首次 `prepare`），首次生成或已有 `pending` 时保留后续 `prepare` 衔接。
- [x] A5　显式 `APP_ENV_FILE`、已装配项目（三层 `project-manifest.json`）、非 Git 部署目录、`test`/`production` 与 `restart` 等入口完全跳过向导，保持常规启停轻量开销与既有入口契约。

见 [实施工单](issues/01-env-sync.md)、[引擎测试](test_env_sync.py)、[依赖跳过测试](test_update_deps.py) 与 [实测记录](verification.md)。
