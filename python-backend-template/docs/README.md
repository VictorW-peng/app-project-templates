# Python 后端文档

| 内容 | 入口 |
| --- | --- |
| 架构、配置、HTTP 契约、运行、验证与构建 | [使用指南](guide.md) |
| 首次启动、PostgreSQL 受控迁移与首管开通 | [首次启动与数据库交付](startup.md) |
| 标签发布、原生部署、镜像导入与回退 | [交付说明](delivery.md) |
| Windows PowerShell 入口与本机状态 | [Windows 指南](../scripts/windows/README.md) |
| PostgreSQL 通用使用约束 | [数据库规范](../../standards/database/postgresql-database-standard-v1.1.md) |
| PostgreSQL/Oracle 兼容边界 | [兼容标准](standards/database-compatibility-standard.md) |
| 外置 SQL 与 Repository 调用规范 | [SQL Mapper 标准](standards/sql-mapper.md) |
| 独立/外管 DBA 结构与种子输入 | [数据库入口](database/README.md) |
| 系统管理表与字段契约 | [数据库契约](database/system-management-schema-contract.md) |

`API -> AppState -> Repository/Service -> Database` 分层与边界以工程 `AGENTS.md` 与源码为准。`docs/database/` 中的手工 SQL 仅供 DBA 使用，运行交付包不打包这些输入。业务开发与模板维护文档见 [docs/docs/](docs/README.md)：[开发指南](docs/development.md)、[模板初始化](docs/template-initialization.md)、[当前状态](docs/STATUS.md)。
