# 独立模板本地环境同步与 update 实测记录

日期：2026-12-30 · 基线：`6c6e804`（分支 `feat/project-environment`）· 引擎：`scripts/setup_local.py`（五模板字节一致）。

## Windows 实测（PowerShell 5.1 / 7.6.11 / Python 3.13.9 / Node 24.18.0 / Git Bash）

| 检查项 | 命令 | 结果 |
| --- | --- | --- |
| 新增引擎同步单测 | `python -I -B -X utf8 .scratch/template-env-sync/test_env_sync.py -v` | 8/8 通过（五份一致、三套环境补齐/保留/幂等、`test`/`production` 不写 `local` 编辑、`renamed_from` 提示与冲突拒绝、未知旧键脱敏提示、禁止键不猜连接串、重复/语法/BOM/链接/Git 写前拒绝、`setup`/`update`/`launch` 状态机及 `pending`/`prepare` 边界） |
| 原有首次引导回归 | `python -I -B -X utf8 .scratch/template-local-setup/test_setup.py -v` | 4/4 通过（五模板覆盖） |
| 依赖跳过/重装适配测试 | `python -I -B -X utf8 .scratch/template-env-sync/test_update_deps.py -v` | 4/4 通过（五模板 Windows + Git Bash：`SETUP_LOCAL_UPDATE=1` 命中跳过重装、锁文件/POM 变更触发重装、Java `jar-build` 保留、Python 服务 `cli` 模式保留） |
| 15 组跨 Shell 启动器接线 | `python -I -B -X utf8 <template>/tests/ops/setup_launcher.py powershell pwsh bash`（五模板） | 15/15 通过（含 `update [local]`、三文件齐全时 `start`/`run local` 进 `launch` 同步、`restart`/`test`/`APP_ENV_FILE`/三层 `project-manifest.json`/非 Git/缺脚本跳过及凭据拒绝） |
| 真实 `service.ps1` + `setup_local.py` 端到端 | 隔离临时仓 `.codex-temp/template-env-sync-599cd7b4543e`（已清理） | 6 项全通过：首次 `update` 建三文件写 `pending=installed` -> 首次 `start` 跳 `install` 跑 `prepare` 清 `pending` -> 常态 `start` 快速同步耗时 0.670s（不重装不跑 `prepare`） -> 新增键 `update` 补三文件且不建 `pending` -> 下次 `start` 不重跑 `prepare` -> 注入 `DATABASE_URL` 写前脱敏拒绝 |
| Windows 控制与 JAR 复用回归 | 五模板 `scripts/windows/tests/control.tests.ps1`（PS 5.1） | 全通过：react 23、java-backend 28（含 JAR 复用）、python-backend 21、java-service 28（含 JAR 复用）、python-service 21 |
| 模板契约与文档检查 | `check_contract.py`、`python-backend-template/tests-template/test_template_contract.py`、`react-frontend-template` `project-shape.test.mjs` + `readme.test.mjs`、`standards/tests/test_documentation.py`、全部 `.sh` `bash -n`、全部 `.ps1` AST 解析、全部 `.sh` LF 检查、变更 `.md` 相对链接检查 | 全通过（`bash -n` 0 错、PS AST 0 错、LF 0 错、14 份变更文档 0 断链） |

## WSL CentOS 10 实测（原生 Linux Bash / Python 3.12.13）

| 检查项 | 命令 | 结果 |
| --- | --- | --- |
| 5 组 Linux 启动器接线 | `python3 -I -B -X utf8 <template>/tests/ops/setup_launcher.py bash`（五模板） | 5/5 通过 |
| Linux 控制器契约 | `bash <template>/tests/ops/service-contract.sh` | 5/5 通过（初始 4/5 通过；随后基于 `b60802d` 修复 `python-backend-template/scripts/start.sh` 两处 `printf '%s\\n'` 并修正 `python-backend-template/tests/ops/service-contract.sh` 第 68 行 `reject check local` -> `reject check invalid` 后，WSL CentOS 10 复跑 `python-backend-template/tests/ops/service-contract.sh` 通过，`sh -n`/`bash -n` 与 LF 核验通过） |
| Java JAR 复用与清理契约 | `java-backend-template/tests/ops/jar-reuse.sh`、`java-service-template/tests/ops/jar-reuse.sh`、`java-service-template/tests/clean-contract.sh` | 3/3 通过 |
| Linux 依赖跳过适配 | `python3 -I -B -X utf8 .scratch/template-env-sync/test_update_deps.py -v` | Linux 用例通过（3 项 Windows 专用跳过） |

## 未验项与边界说明

- 本轮严格离线、无库、无常驻实例、无外部仓改动：未连接真实 PostgreSQL/Oracle、未执行真实联网 `npm ci`/`uv pip sync`/`mvn go-offline`、未拉起常驻开发服务或执行 Docker 镜像与正式标签发布。
- WSL CentOS 10 未安装 Python 3.13，因此 `scripts/setup_local.py` 本体的引擎单元测试在 Windows Python 3.13.9 执行，原生 Linux Python 3.13 环境下的引擎实跑与 Agent 仓联合回归待平台验收。
- 未执行五模板全量语言级构建/单测（Maven `verify`、React Vitest/Playwright、Python 全量 `pytest`），本轮改动仅限于独立本地环境同步引擎、双端启动器、依赖跳过适配与文档，未触碰任何业务代码、前端 UI 或数据库迁移修订。

## 平台整合复验

2026-12-30 合入前端主线后，在隔离副本核对与 `b60802d` 一致的 React 源码、端到端用例与依赖锁。Windows 离线安装、类型检查、3 个文件共 32 项 Vitest 及 17 项 Chromium Playwright 均通过，覆盖切回窗口、空闲后操作、保留草稿和权限变化。Java 独立服务在 JDK 17 下完成离线更新，重复更新复用依赖，启动后 `/health` 与 `/api/example/greeting?name=Ada` 均返回 HTTP 200，随后正常停止。

`b016e4b` 只修正 Python 后端启动脚本换行、契约测试和记录，WSL 复验结果见上表。本记录只覆盖本机开发同步，未验证生产部署。
