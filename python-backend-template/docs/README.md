# Python 后端文档

| 内容 | 入口 |
| --- | --- |
| 架构、配置、HTTP、运行、验证和构建 | [使用指南](guide.md) |
| PostgreSQL 使用约束 | [数据库规范](../../standards/database/postgresql-database-standard-v1.1.md) |
| PostgreSQL/Oracle 兼容边界 | [兼容标准](standards/database-compatibility-standard.md) |
| 外置 SQL 和 Repository 调用方式 | [SQL Mapper 标准](standards/sql-mapper.md) |
| DBA 结构与种子输入 | [数据库入口](database/README.md) |
| 系统管理表与字段契约 | [数据库契约](database/system-management-schema-contract.md) |

API/AppState/Repository/Service 的边界以本版 AGENTS 和源码为准。SQL 只作 DBA 输入，文档进入构建产物不代表应用会执行它。业务开发与模板维护文档见 [docs/docs/](docs/README.md)：[开发指南](docs/development.md)、[模板初始化](docs/template-initialization.md)、[当前状态](docs/STATUS.md)。
