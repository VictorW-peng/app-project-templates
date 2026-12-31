# Python 后端文档索引

本目录汇集 FastAPI 应用后端模板的业务开发、模板维护与工程状态入口，供日常开发和项目派生查阅。

| 内容 | 入口 |
| --- | --- |
| 日常业务开发、工具、提示词和交付检查 | [开发指南](development.md) |
| 维护模板、从本套派生新业务项目 | [模板初始化](template-initialization.md) |
| 当前实际验证和未验收事项 | [本工程状态](STATUS.md) |
| 架构、配置、HTTP、运行、验证和构建 | [使用指南](../guide.md) |
| PostgreSQL 受控迁移与首管开通 | [首次启动与数据库交付](../startup.md) |
| PostgreSQL/Oracle 兼容边界 | [兼容标准](../standards/database-compatibility-standard.md) |
| 外置 SQL 和 Repository 调用方式 | [SQL Mapper 标准](../standards/sql-mapper.md) |
| DBA 结构与种子输入 | [数据库入口](../database/README.md) |

## 能力范围

本模板作为独立 FastAPI 应用后端维护，与 `react-frontend-template` 前端基座配套使用，内置 `/api/auth/*` 四项认证端点、九项成员与角色管理操作、只读产线工装台账，以及健康检查、定时调度、`runtime_states` 演示链路与可观测性。

派生正式业务项目时，请按初始化指南改写本索引，移除模板初始化与原模板状态入口，保留目标项目自己的开发指南与状态记录。

跨项目通用要求可查阅 [公共规范库](../../../standards/README.md)；本项目自己的初始化、框架/业务规范和契约测试仍由本项目维护。
