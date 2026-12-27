# PY2 · 原登录复核与在用工装查询

2026-12-27，内嵌应用模板仓 `main` 工作树。先完成 [PY1 复验](python-verification.md#首轮修正)，再按 [PY2](issues/02-python-agent.md) 实施。证据来自 Windows、真实 FastAPI 路由、事务替身和受控 UTC 时钟。未使用实际数据库、模型或 Agent 服务。

## 可复现验证

在 `python-backend-template/` 复用工程锁定环境。

```powershell
.\.venv-windows\Scripts\python.exe -m pytest tests/integration/test_agent_access.py tests/integration/test_auth_api.py tests/unit/test_system_database.py tests/unit/test_openapi_export.py -q
.\.venv-windows\Scripts\python.exe -m pytest tests/integration/test_agent_access.py tests-template/test_agent_vectors.py tests/unit/test_config.py -q
.\service.ps1 verify
```

- 先跑向量、内部路由、配置与双库测试，12 项失败、11 项通过。缺少会话引用、复核路由与配置，替身也缺少助手权限。补齐后同组 23 项通过。
- 增加授权矩阵、共享台账与回滚后，第一条命令阶段性通过 49 项。再补来源与请求 ID 脱敏测试，两项先失败。修正后第二条命令通过 22 项。
- 首轮 Windows 原生 verify 退出码 0。生命周期和清理契约 21 项、依赖锁检查、Ruff、pytest 135 项和模板测试 7 项通过。跳过 18 项，其中 7 项需 Linux 发布环境，11 项需 Linux shell。未改动 `uv.lock`。仅工程脚本启动自身的临时控制测试夹具。
- 公开导出的 12 条路径、14 个操作及 26 个模型与[共享快照](../../react-frontend-template/openapi/openapi.json)只读比对，方法、操作 ID、认证、响应状态、请求响应引用和模型字段、类型、必填项一致。开关两态均检查 OpenAPI 不含内部路径或 `session_ref`。

## 回归范围

- [x] [模板专用测试](../../python-backend-template/tests-template/test_agent_vectors.py)直接读取[共用向量](../../standards/agent-access-v1.json)，校验三组请求与响应、四类目标和六种错误。独立工程的 [TestClient 测试](../../python-backend-template/tests/integration/test_agent_access.py)不依赖公共文件。覆盖绑定错误、重复服务头、用户凭据混用、原方法与精确来源、禁止查询串和无重定向。
- [x] 默认关闭且无内部路由，每次成功登录仍生成独立非凭据 UUIDv4，原引用不会续期或切换到其他登录。验证两次独立登录、退出、切换、停用再启用、重登、默认 72 小时和 1 分钟期限的最后一秒与到期点。
- [x] 验证两权四种组合、目录缺项、整组替换和回滚。决定后撤权，取数和复用立即拒绝。精确核验工具来源、发起方、空参数、运行编号和范围。网页与助手读取同一份结构化台账，助手只投影在用项的 id、name。核验或成功审计失败返回 503。
- [x] 按请求 ID 核对已验成员、动作、结果和有效运行及调用编号。凭据和引用不作请求 ID，引用不作审计关联值。Uvicorn 内部访问日志过滤经模拟记录验证，未联调网关。双库仅离线编译和检查映射、唯一约束与种子文本。

## R05 原登录与授权一致性

2026-12-27。原实现先读登录，再仅按成员编号查询权限。[授权 SQL](../../python-backend-template/src/app/sql/system/auth_find_permissions.sql)现用同一语句匹配应用、环境、原登录引用、成员编号、未撤销、启用、未删除及版本，左连接当前有效的角色和权限。查询无行返回 401，有效成员无角色则返回空授权。沿用两种方言的 UTC 截止读取，权限查询后仍以可控时钟判定剩余整秒。登录签发也在同一事务先写原登录、再读取其权限，失败整体回滚。

在 Python 工程目录运行以下两条命令即可复验。

```powershell
.\.venv-windows\Scripts\python.exe -m pytest tests/integration/test_agent_access.py -k revoked_login -q
.\.venv-windows\Scripts\python.exe -m pytest tests/integration/test_agent_access.py tests/unit/test_system_database.py tests/unit/test_system_security.py -q
```

- [x] 第一条命令修正前 3 项失败。双线程 TestClient 在读到登录 A 后暂停。另一请求退出 A，确认 me 401，再授回台账权，恢复原请求。tool、reuse 和 tooling/in-use 原先均返回 200。
- [x] 修正后第二条命令 27 项通过。仅助手权时三项均为 403，交错中的原请求和随后重查 A 均为 401。暂停请求只记一条 401，未读取台账。同一成员的有效登录 B 获得两权后仍为 200。
- [x] 双库离线核验包括 PostgreSQL 与 Oracle 绑定参数、关联条件以及失效和空授权的区分。事务替身在该交错场景只模拟已提交写入，防止失败请求恢复整个内存快照。尚未在真实数据库验证并发隔离。
- [x] R05 修正后 Windows `.\service.ps1 verify` 退出码 0。主测试 139 项、模板测试 7 项、生命周期与清理契约 21 项、依赖锁和 Ruff 均通过。18 项 Linux 专项跳过。

## 交接

默认 `AGENT_BRIDGE_ENABLED=false`。启用时按[指南](../../python-backend-template/docs/guide.md#按需接入助手)注入独立 `AGENT_BRIDGE_TOKEN` 与固定 `AGENT_BRIDGE_APP_ID`，后者等于显式 `AGENT_ID`。Agent 端负责先按 `service_identity()` 派生的运行域核对 `AccessTarget.app_id`，再由适配层发送已配置外部值。Python 仅匹配部署绑定，拒绝请求覆盖。首建与既有库追加见 [DBA 输入](../../python-backend-template/docs/database/README.md)。

- [ ] 平台使用获准的独立 PostgreSQL 空库、固定 `app` schema 验证首管、SQL、事务、并发、按次撤销和审计。Oracle 驱动与实际字节上限另验。
- [ ] 平台完成 R03 与 P5，实测前端生成和构建、根与子路径代理隔离、新建和追加、Agent 适配与模型。Linux、容器与正式发布本轮未验。
