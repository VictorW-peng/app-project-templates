# Python 独立服务开发指南

Python 通用写法遵循 [Python 通用开发规范](../../standards/python/python-development-standard.md)；本指南约束独立服务的 HTTP/CLI 装配、业务分层、错误处理与测试边界。

## 开始开发

开始前先阅读本工程 `AGENTS.md` 与 [能力选择](feature-selection.md)，检查当前实现与未提交改动。正式业务开发前须先填写 [功能设计模板](../../standards/templates/service-feature-design.md)，明确接口、认证/权限、数据、外部依赖与验收标准；未明确的字段、认证方案或数据库结构保持待确认。

HTTP 装配集中在 `src/service_app/application.py`，配置验证位于 `config.py`，CLI 入口位于 `__main__.py`。业务按领域放入 `modules/<domain>/`：HTTP 路由仅处理协议映射，有真实编排逻辑时建立 `Service`，确需持久化时再引入短生命周期 Session 的 SQLAlchemy `Repository` 并由应用统一关闭资源。CLI 通过子命令复用同一业务逻辑，业务模块不得依赖 FastAPI `Request`。

## API 与权限

- 正式业务 API 挂载在 `/api`，健康检查位于 `/health`。示例端点 `greeting` 仅在 `local` 环境注册，替换为真实业务时同步移除示例测试与说明并补充正式测试。
- 认证与权限边界（匿名、服务间身份或用户权限）须在功能设计中明确；模板默认不包含用户表或权限码，选定方案后补齐未认证、无权限与允许访问测试。
- 明确请求体、响应体、参数上限与稳定 `errorCode`：参数校验失败默认 HTTP `422`，资源不存在 `404`，未分类服务端错误 `500`。异常响应与日志严禁泄露输入值、凭据或内部配置。
- OpenAPI 文档从真实 `create_app` 导出（不启动服务）：`PYTHONPATH=src <虚拟环境>/bin/python scripts/export_openapi.py local`（传入 `production` 可导出生产路由集）。

## 数据与外部依赖

模板默认不接入数据库、缓存或消息队列。新增持久化前先确认选型与连接方式，配置样例仅保留非敏感占位；SQL 必须参数化、排序字段走白名单、列表查询设上限，写入操作使用显式事务并明确回滚与并发策略。数据库结构与种子交由 DBA 管理，应用启动、构建与默认测试不执行 DDL、迁移或自动初始化。

外部客户端统一创建与关闭并设置连接/读取超时；仅对幂等操作做有限退避重试并明确失败映射。默认单元测试使用替身，不访问外部真实系统。

## 实现与验证

先补接口契约与测试，再实现业务逻辑与适配层，最后同步配置和文档。完整验证运行 `bash service.sh verify`（Windows 为 `.\service.ps1 verify`）；涉及脚本、构建或启停逻辑变更时，补充检查脚本语法、打包白名单及 PID 身份校验。

纯文档整理检查相对链接、锚点与受影响契约。实质进展同步更新 [状态记录](STATUS.md)，如实区分自动化验证与目标环境联调结果。
