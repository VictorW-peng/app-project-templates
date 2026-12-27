# PY1 · 用 Python 跑通现有 React 登录、管理和台账

**已通过评审并完成 PY1 离线实施，平台待验 P5。** 见[验收记录](../python-verification.md)。 一名负责人只写 `python-backend-template/` 及本单验证记录。按[规格 P1–P5](../spec.md)、[设计](../design.md)、[Python 规则](../../../python-backend-template/AGENTS.md)和[派生约定](../../../python-backend-template/docs/docs/template-initialization.md)执行。公共标准、React 和初始化器由平台另派，可并行。公共契约已由平台同步，联验需要 Python 导出和初始化器装配。不依赖 Agent。

## 实施与验收

- [x] **先红后绿**　扩展 `tests/integration/test_auth_api.py`、`tests/unit/test_openapi_export.py` 和管理、台账、会话、双库测试。用 TestClient、可控时钟和仓储替身复现缺少网页响应、me 字段不符、错误码和缺失操作。保留原四项认证及拒绝额外字段的测试。记录失败断言与修复结果。
- [x] **先交导出**　在 `src/app/` 下的 `api/`、`system/schemas.py`、`bootstrap/` 定义真实路由和模型。为 `scripts/export_openapi.py` 增加 `--scope application`，保留默认完整导出及 local 示例测试。由同一 FastAPI schema 提取公开应用操作和引用模型，`servers[0].url=/api`，路径不重复前缀。按[快照](../../../react-frontend-template/openapi/openapi.json)逐项比对 12 条路径、14 个操作、分页/请求头、必填项、登录互斥响应、Cookie 或 Bearer、错误、204 空正文及 React 导入的类型名。验证两次导出稳定，实际响应和文档一致。禁止手抄快照。
- [x] **P3–P4**　在 `src/app/core/config.py`、三份标准环境文件、`api/auth.py`、`api/error_handlers.py`、`system/` 和 `sql/system/` 实现来源、凭据、固定期限及版本撤销。测单次退出、混用拒绝、停用与签发交错、慢审计跨到期、并发改密仅一次成功。拒绝时既不创建也不误撤登录。
- [x] **P1–P2、P4**　管理和台账分别设路由，台账仅返回可替换只读工装数据，无业务表。验证首管、单项管理人和普通成员，含跨页选项、非法关联、重名、直接撤权与恢复。对照[首批 PostgreSQL 证据](../../foundation-local/platform-verification.md)验证同请求换人、100 项角色替换和清空、审计中途失败整体回滚及日志脱敏。
- [x] **交付**　更新 `docs/database/` 双库结构、种子和首管手册，核对方言、唯一冲突及序列。同步 README、使用和初始化指南、`docs/docs/STATUS.md`、`tests-template/`。修正现行说明中不存在的 `auth.required` 开关及 PostgreSQL 可随意换 schema 的说法。保留导出脚本中的服务名、版本与指标标识替换点。无新服务、依赖或自动建库流程。

## 复验与分工

- [x] **R08 派生规范定位**　数据库规范测试按后端清单的 `project_dir` 核对实际目录，再定位项目根规范。覆盖默认和自定义路径、无清单、错配及缺失，见[离线复验](../python-verification.md#r08-派生规范定位)。平台另行重新生成并跑完整验证。R06、R07 本次仅核对影响。

- [x] **首轮修正**　R01 三类管理 PUT 共用正整数路径与审计目标，R02 两渠道退出先拒绝任何非空正文，R04 Oracle 的审计明细显式按字符计长。详见[修正记录](../python-verification.md#首轮修正)。R03 留给派生联验。

- [x] **PY1 离线**　在 Python 工程按 [Windows 入口](../../../python-backend-template/scripts/windows/README.md)安装锁定依赖或复用有效环境。运行 `.\.venv-windows\Scripts\python.exe -m pytest tests/integration/test_auth_api.py tests/unit/test_openapi_export.py -q` 和 `.\service.ps1 verify`。以 `.\.venv-windows\Scripts\python.exe scripts/export_openapi.py --scope application --output <独立临时目录>/application.json` 交付可复核导出。记录命令、通过、失败、跳过和未测项。
- [ ] **平台与前端联验 P5**　在派生副本按锁安装，从改名后的后端重复上一步导出。前端显式设置 `OPENAPI_SOURCE` 为该文件绝对路径，避免[默认同步](../../../react-frontend-template/scripts/sync-openapi.mjs)导入全量路由。运行 `npm run api:sync`、`npm run api:check`、`.\service.ps1 verify` 和 `.\service.ps1 build production`。不覆盖共享 React 模板。检查生成类型可直接编译原页面。后端也执行 verify 和生产构建。
- [ ] **平台实测**　仅在获准的独立空 PostgreSQL 数据库使用固定 `app` schema，不能复用 Java 的随机 schema 做法。DBA 审核执行并核对首管，运行环境注入连接。分别在后端、前端用 `.\service.ps1 start local`，检查 15012 的 `/health/readiness`，从 15010 访问根路径及子路径两套派生项目，逐套跑 P1–P4 和真实并发回滚，逆序 `.\service.ps1 stop`。仅 readiness 200 不证明表和授权已就绪。没有获准环境时先交离线结果，真实数据库、Oracle、生产代理及 Linux 分列未测。
