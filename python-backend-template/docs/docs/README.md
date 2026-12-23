# Python 后端文档索引

本目录是 FastAPI 后端模板的项目文档入口，覆盖业务开发、模板维护与当前状态。

| 内容 | 入口 |
| --- | --- |
| 日常业务开发、工具、提示词和交付检查 | [开发指南](development.md) |
| 维护模板、从本套派生新业务项目 | [模板初始化](template-initialization.md) |
| 当前实际验证和未验收事项 | [本工程状态](STATUS.md) |
| 架构、配置、HTTP、运行、验证和构建 | [使用指南](../guide.md) |
| PostgreSQL/Oracle 兼容边界 | [兼容标准](../standards/database-compatibility-standard.md) |
| 外置 SQL 和 Repository 调用方式 | [SQL Mapper 标准](../standards/sql-mapper.md) |
| DBA 结构与种子输入 | [数据库入口](../database/README.md) |

## 来源

- 前身为全栈脚手架的后端部分；2026-12-23 起作为独立后端模板维护，前端基座由 react-frontend-template 承担。
- 管理端 CRUD（用户/角色/部门/菜单）已于 2026-12-23 移除；保留认证五端点、健康检查、调度、runtime_states 演示与可观测性。

本索引包含模板专属入口；派生正式业务时需按初始化指南改写，移除模板初始化和原模板状态链接，保留目标自己的开发指南。

跨项目通用要求可查阅 [公共规范库](../../../standards/README.md)；本项目自己的初始化、框架/业务规范和契约测试仍由本项目维护。
