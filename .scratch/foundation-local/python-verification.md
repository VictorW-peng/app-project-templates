# Python 公共认证删减验证

2026-12-26 在 Windows、PowerShell 7.6.11、Python 3.13.9、uv 0.9.26 下完成[工单 03](issues/03-auth.md)的本地验证。工程原无 Windows 虚拟环境，通过 `.\service.ps1 install` 按现有锁安装并保留 `.venv-windows`。

## 结果

| 检查 | 结果 |
| --- | --- |
| `.\.venv-windows\Scripts\python.exe -m pytest -q tests/integration/test_auth_api.py` | 先加断言，4 项失败、12 项通过。旧查询仍返回 200，导出多一项操作，登录模型和实际响应均多出旧字段。移除后 16 项全通过。 |
| `scripts/export_openapi.py` | 从 FastAPI 应用导出 JSON，认证仅有下表四项。旧路径、字段和占位模型均未导出。登录请求两个字段必填，禁止额外字段。成功响应顶层字段与实际响应一致。 |
| `.\service.ps1 verify` | Windows 控制契约 21 项、依赖锁检查、Ruff、模板契约 6 项通过。pytest 90 项通过，跳过 Linux 脚本 11 项与 Linux 发布 7 项。 |

## TestClient 实际响应

沿用 [FakeAuthService](../../python-backend-template/tests/integration/test_auth_api.py)，通过完整 HTTP 路由和序列化模型验证。旧查询返回 404。

| 操作 | 结果 |
| --- | --- |
| POST `/api/auth/login` | 只接受 `username`、`password`。200 返回 `access_token`、`token_type`（Bearer）、`expires_in`、`user`。字段无效或夹带旧字段返回 400 `invalid_request`，错密返回 401 `invalid_credentials`。 |
| GET `/api/auth/me` | 携带有效 Bearer 返回 200 和当前用户，缺令牌返回 401 `unauthenticated`。 |
| POST `/api/auth/logout` | 撤销当前令牌，返回 204 空正文。 |
| PUT `/api/auth/password` | 旧密码错误返回 401，新密码过短返回 400，成功返回 204 空正文。 |

## 边界

检查 Python 源码、脚本、说明和派生指引后，旧名称只在拒绝旧输入及验证删除的测试中保留。现有 FastAPI 导出自动列出 422，认证参数校验实际返回 400。Python 的 `PermissionUser` 相较[公共契约](../../standards/auth-contract.md)仍多 `status`、`dept_id` 和 `dept_name`。两处差异改动前已存在，本单保留原有错误处理和用户信息。

未启动业务服务，未接库，未运行 Linux、镜像、发布及派生联调。真实 PostgreSQL 与派生验收由平台另行记录。
