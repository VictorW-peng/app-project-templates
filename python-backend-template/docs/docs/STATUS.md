# python-backend-template 当前状态

更新日期：2026-12-23。

## 当前实现

- 定位为纯后端源码模板：FastAPI 应用后端基座，与 react-frontend-template 组合构成完整 Web 应用，也可独立派生为业务后端服务。原全栈脚手架的前端部分已拆分，本模板不再包含任何前端内容。
- 认证按仓库根 [standards/auth-contract.md](../../../standards/auth-contract.md) 实现 `/api/auth/*` 五端点（captcha、login、me、logout、password）；保留健康检查、调度、runtime_states 运行时状态演示（仅 local 工程参考）与可观测性。
- 管理端 CRUD（用户/角色/部门/菜单接口与页面链路）已于 2026-12-23 移除；`docs/database/` 中的系统管理表结构与种子模板继续作为 DBA 输入保留，认证所需的用户、角色、权限、会话表仍由其提供。
- 服务端口 15012；包名与服务名标识为 `python-backend-template`，指标命名空间 `python_react_template` 保持为派生时需替换的模板标识。
- 不包含 Alembic 或自动建表；三份 `.env.<环境>` 只含可提交占位值，Windows 使用 `.venv-windows/`。
- `tests-template/` 维护模板自身契约测试（目录结构、旧标识清零、模板边界），不进入目标业务项目。

## 最近验证

- Windows：`uv run pytest -q`（`$env:PYTHONPATH='src'`）78 passed、11 skipped（Linux 专项用例跳过），0 failed；测试覆盖认证契约、配置校验、SQL Mapper、调度、可观测性与交付边界。
- `uv run pytest tests-template -q` 模板契约测试通过；模板目录内已无旧路径与旧标识引用。
- 以下为此前工程验证记录；当前目标环境、外部依赖及部署验收仍按实际证据另行记录。原全栈时期的前端验证记录随前端拆分移出，由 react-frontend-template 自行维护。

## 待办与边界

- 真实数据库、目标部署、回滚和外部集成验收仍需按实际环境记录；Windows 尚未连接真实数据库启动。
- runtime_states 演示链路是可替换参考，不构成业务功能承诺。
- 依赖基线沿用 `uv.lock` 锁定版本，未升级；换源或升级需按 AGENTS 依赖规则另行执行。
- 本地提交与远程同步状态以 Git 记录为准。
