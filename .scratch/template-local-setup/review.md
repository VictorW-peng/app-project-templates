# 评审记录

最新结论见[本机开发范围复核](#本机开发范围复核)。以下保留当时的复核范围。

## 评审摘要

- 当前轮次　1 / 3（首次代码评审，无用户授权的追加轮次）
- 本次操作　首次评审
- 评审结论　代码评审通过，验收待完成（适用版本 `39fcdc9`，比较基准 `7ddcabd`）
- 未解决阻塞项　0 项（其中待复验 0 项）
- 非阻塞建议　0 项
- 必要验收　本仓离线与模拟回归已覆盖 A1–A4 代码路径（4 项引擎回归 + 五模板 × PowerShell 5.1 / PowerShell 7 / Git Bash 共 15 组启动器接线回归 + 分阶段续跑模拟均通过）；明确取消项 0；失败项 0；待平台实机验证 1 项（`R01`：独立模板真实本地安装与启动至服务 `ready`）
- 下一步　结束本仓代码评审；交接平台验证五套独立模板真实本地 `setup local` 与首次 `start local` 至服务 `ready` 可供开发

## 问题记录

| 编号 | 等级 | 状态 | 依据与触发条件 | 影响 | 验证方法 |
|---|---|---|---|---|---|
| R01 | 验收待验（非代码缺陷） | 待平台验证 | **依据**：[spec.md](spec.md) A1、A3 与 [01-setup.md](issues/01-setup.md)（平台对照共同实现与实际启动结果，范围仅限独立模板本机 `setup` 与首次启动至服务 `ready` 可供开发）。<br>**未验范围**：本仓按只读离线约束使用临时隔离 Git 仓库、模拟引擎及控制器桩完成全部逻辑与跨 Shell 接线核验，未执行真实依赖安装、未连接开发专库、未拉起常驻服务，也未在原生 Linux 实跑 `bash service.sh setup/start local`。 | 离线模拟回归不能替代真实工具链安装与服务进程首次启动至 `ready` 的实机确认。 | 由平台在隔离开发环境中对独立模板检出执行 `setup local`（核对生成三套环境文件、完成依赖安装且零数据库连接）与首次 `start local`（后端完成 `prepare local` 衔接，五套服务均到达 `ready` 可供本地开发，二次启动不再重复触发向导）。 |

## 评审历史

### 第 1 轮 · 首次评审

- **比较基准与交付版本**　比较基线 `7ddcabd`，交付版本 `39fcdc94d9cb7f9bafb947221c487906a455c13c`（含 `61ca77f`、`39fcdc9` 共 2 个提交、41 个文件变更），工作区干净无未提交改动。
- **检查范围与证据**
  - **五项核心要求逐项核查**：
    1. **干净 Git 检出生成三套文件（A1）**：五套模板交付的 `scripts/setup_local.py` 字节级完全一致（且与 `agent-service-template` `backend/scripts/setup_local.py` 一致），仅依赖 Python 3.13 标准库。首次写入前由 `git_guard` 校验处于 Git 工作区、`.env.local`/`.env.test`/`.env.production`/`.startup/setup-local.pending` 未被 Git 跟踪且均被 `.gitignore` 忽略，拒绝软硬链接及目录替换，通过 `.startup/` 临时文件原子写入。按五套 `startup.json` v2 声明与 `when.environment` 渲染三套私有文件：仅 `local` 生成 `TOKEN_SECRET`（`java-backend-template`）并允许交互补齐必填连接项，`.env.test` 与 `.env.production` 不写入本地密钥、口令或本地回环数据库地址。
    2. **已有值与进程注入保护（A2）**：已存在的 `.env.*` 原文、注释、手工项及已生成密钥在重复执行时完整保留；仅当 `.env.local` 仍有缺失必填项并通过交互补录时在文件末尾按原换行符追加，不覆盖既有键。`collect()` 按 `os.environ -> .env.local -> defaults.local` 取值：进程已注入项不重复询问、不回写进私有文件；进程或文件中显式留空且 `empty_allowed=false` 的必填项直接报错阻断，不回退默认值；非交互缺项仅输出缺失键名。启动器在进入向导前显式拒绝携带 `FIRST_ADMIN_FILE`、`FIRST_ADMIN_PASSWORD`、`DATABASE_MIGRATION_CREDENTIAL_FILE`，且 `install` 子进程自动剥离全部声明配置键。
    3. **`setup` 不连库（A1）**：`service.ps1 setup [local]` 与 `bash service.sh setup [local]` 仅执行 `configure(root)` 和组件自身 `install`，完成后将 `.startup/setup-local.pending` 记为 `installed` 即退出，不调用 `prepare` 或任何数据库动作，也不启动服务。
    4. **首次启动衔接与失败续跑（A3）**：五套 `service.ps1` 与 `service.sh` 仅在 `run`/`start`、`local` 环境、未设 `APP_ENV_FILE`、独立 Git 检出且缺少任一 `.env.<env>` 或存在 `.startup/setup-local.pending` 时，于获取控制器锁之前执行 `setup_local.py launch`。若前序 `setup` 已写入 `installed` 且配置无变更则跳过重复 `install`；随后仅对声明支持 `"prepare"` 动作的两套应用后端前台直通调用 `prepare local`（沿用既有受控目标确认与首管入口），三套无库模板直接进入服务启动；`prepare` 成功后才移除 `.startup/setup-local.pending`，中途失败或取消则保留标记供下次 `start local` 续跑。
    5. **已装配根向导与其余入口不冲突（A4）**：`service.ps1`、`service.sh` 与 `setup_local.py` 均检查 `.`、`..`、`../..` 三层 `project-manifest.json`（覆盖初始化器 `flat`、`role`、`services/<role>` 全部布局深度），已装配工程的组件启动完全跳过独立向导，显式误调 `setup` 明确提示改用根目录 `dev start`；`APP_ENV_FILE`、`test`/`production`、`restart`、`check`、`build`、`verify`、`install` 及非 Git 产物目录均不触发向导，生产镜像与发布清单未引入开发期 Python 依赖。
  - **本次离线独立复验实测**（零连库、零启服务、未读取任何真实私有文件、无临时产物残留）：
    - `python -I -B -X utf8 .scratch/template-local-setup/test_setup.py`：4 项引擎回归全部通过（覆盖五模板三文件生成与重入保护、Git 跟踪/未忽略/不可用前置阻断、非交互缺项与交互补录密码特殊字符脱敏、显式空值/重复键/硬链接拒绝）；
    - 五套模板 `tests/ops/setup_launcher.py` 分别在 `powershell`（5.1）、`pwsh`（7）与 Git `bash` 下实跑：5 × 3 = 15 组启动器接线测试全部通过；
    - 离线临时 Git 仓状态机演练：核实五套模板 `setup` -> `launch`（含后端 `prepare` 首次失败保留 `installed` 标记、重试跳过 `install` 直接续跑 `prepare` 成功后清除标记）调用序列完全符合设计；
    - `react-frontend-template` `project-shape.test.mjs`（6 项）、`python-backend-template` `test_template_contract.py`（6 项）、全仓 `.sh` 脚本 `bash -n` 语法检查与 `7ddcabd..39fcdc9` 变更 Markdown 相对链接检查全部通过。
- **结论与依据**　判定为**代码评审通过，验收待完成**（适用版本 `39fcdc9`）。未发现阻塞本需求的代码缺陷（P0/P1 均为 0）；真实工具链安装与本地服务启动至 `ready` 交由平台实机验证（`R01`）。

<!-- 后续按时间追加。实施方按编号写修复版本、验证结果和待复验状态。设计方写复验结果和结论。证据核对与人工决策保留当前轮次，记录适用版本、决定及范围。 -->

## 本机开发范围复核

2026-12-30，仅补验收证据与用户范围决定，**正式评审通过（限本机开发）**。无未解决的 P0、P1，不增加评审轮次。

R01 补证见[启动任务](issues/01-setup.md)。Windows 在 `39fcdc9` 的独立副本安装依赖。两种后端在专库准备后启动，React 和两种独立服务从首次启动进入向导，五个组件的健康接口或首页均返回 HTTP 200。WSL 覆盖配置与入口，完整服务联调使用 Windows。
