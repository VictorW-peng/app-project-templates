# XJ-P · Python 按同一契约开通和关联

只负责 `python-backend-template/`，与 [PY1 修复](../../foundation-python/review.md)、[PY2](../../foundation-python/issues/02-python-agent.md) 同一负责人串行整合。按[规格](../spec.md)、[共同设计](../design.md)和[Python 规则](../../../python-backend-template/AGENTS.md)执行。先用 TestClient、受控时钟和 `tests/system_store.py`，不依赖 Java 启动。

## 文件与顺序

1. `src/app/core/config.py` 显式映射同名配置，保持 `APP__ENV` 和现有 Cookie 配置。`bootstrap/{init_app,state}.py` 选装 `api/xinjing.py`。仅首跳独立处理查询串、验签及 303，避免公开登录校验或自动 422 截断。管理操作复用 `ApplicationRoute` 和来源校验。核对 `observability/logging.py`、Uvicorn 与错误处理。当前未声明 JWT 直接依赖，选用支持 RS256 的受维护库，按工程规则同步 `pyproject.toml` 与 `uv.lock`。
2. `system/{service,management,repository}.py` 分离验密和签发，复用 PY2 的每次登录引用、版本、到期、事务及审计。纯芯境成员禁止验密及改密。`sql/system/`、`docs/database/` 同步双库关联唯一性、待授权锁定、首管和增量 DBA 输入，不自动迁移。`api/openapi.py`、`scripts/export_openapi.py` 加 `--scope xinjing`，保留 application 范围。同步 `docs/guide.md`、`docs/docs/STATUS.md`。

## 验收

- [x] `tests/integration/test_xinjing.py` 用本地模拟票据覆盖 X1–X6。断言获准换人前失败不改甲登录、撤销后签发失败不复活甲登录、成功仅撤旧次、纯芯境无可用口令、角色不回补。受控关联并发只成功一次，审计失败回滚，日志无原票据。
- [x] `tests/unit/{test_system_database,test_openapi_export}.py` 核对 PostgreSQL、Oracle 方言及 Java 等价响应。基础 12/14、选配 2/3，逐项核对操作、字段、状态码及 303 头。把测试输入和行为交轻量负责人，不复制本服务或连接池。
- [x] 按 [Windows 指南](../../../python-backend-template/scripts/windows/README.md)在工程根运行 `.\.venv-windows\Scripts\python.exe -m pytest tests/integration/test_xinjing.py tests/integration/test_auth_api.py tests/unit/test_system_database.py tests/unit/test_openapi_export.py -q`、`.\service.ps1 verify`。不连实库。后续 PostgreSQL 验证限平台获准的独立空库固定 `app` schema。

2026-12-27 已完成本地实现和 J01–J03 对齐。定向 57 项、Windows verify 167 项、模板 7 项和控制器 21 项通过，18 项 Linux 专项跳过。[验证与轻量交接](../python-verification.md)列出导出、模拟输入、未测项和平台依赖。

## Python 首轮复审修正

- [x] P01 先复现不存在的候选成员、开通和关联审计失败时的目标错记。拒绝审计保留已锁定的待授权编号，无已核记录时留空。成功审计针对实际成员。覆盖重复确认、成员被占用、回滚和请求号关联。
- [x] P02 首跳和预关联共用模板的 UTF-8 1024 字节上限，原文不截断、不修剪。待授权核对独立按原文比较，错配 409。同步选配 OpenAPI 与 DBA 首管说明。验收证据见[复审回归](../python-verification.md#p01p02-复审回归)。
- [x] 2026-12-27 定向 19 项通过。Windows verify 通过 172 项，Linux 专项跳过 18 项，另通过模板 7 项和控制器 21 项。平台独立复审与实库验收另行跟进。

## Python 第二轮复审修正

- [x] P01 仅修正首跳自动授基础角色时的拒绝审计。新登记随事务回滚时目标为空，已有待授权记录保留原编号，成功仍记实际成员。覆盖基础角色不存在、两种成功审计失败、正常开通，以及拒绝记录脱敏和请求号关联。见[定向验证](../python-verification.md#p01-首跳自动开通)。
