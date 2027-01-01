# Python 后端文档

| 内容 | 入口 |
| --- | --- |
| 架构、配置、HTTP 契约、运行、验证与构建 | [使用指南](guide.md) |
| 日常业务开发、工具、提示词和交付检查 | [开发指南](development.md) |
| 维护模板与派生新业务项目 | [模板初始化](initialization.md) |
| 当前能力、验证范围与待办 | [本工程状态](STATUS.md) |
| 首次启动、PostgreSQL 受控迁移与首管开通 | [首次启动与数据库交付](startup.md) |
| 标签发布、原生部署、镜像导入与回退 | [交付说明](delivery.md) |
| Windows PowerShell 入口与本机状态 | [Windows 指南](../scripts/windows/README.md) |
| PostgreSQL 通用使用约束 | [数据库规范](../../standards/database/postgresql-database-standard-v1.1.md) |
| PostgreSQL/Oracle 兼容边界 | [兼容标准](standards/database-compatibility-standard.md) |
| 外置 SQL 与 Repository 调用规范 | [SQL Mapper 标准](standards/sql-mapper.md) |
| 独立/外管 DBA 结构与种子输入 | [数据库入口](database/README.md) |
| 系统管理表与字段契约 | [数据库契约](database/system-management-schema-contract.md) |

FastAPI 后端提供四项认证操作、九项成员与角色管理操作和只读工装台账，可与前端基座组合使用。健康检查、调度与监控独立于业务接口，本地还提供运行时状态示例。

`API -> AppState -> Repository/Service -> Database` 分层见 [工程规则](../AGENTS.md)。跨项目约定见 [公共规范库](../../standards/README.md)。`docs/database/` 的手工 SQL 仅供 DBA 使用，不进入运行包。
