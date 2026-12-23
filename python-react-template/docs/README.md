# Python 文档

本套恢复原 FastAPI + React 框架，保留其认证、数据模型、开发工具和技术规范，与 Java、MCP 独立维护。

| 内容 | 入口 |
| --- | --- |
| 日常业务开发、CLI、生成器和 OpenAPI | [开发指南](development.md) |
| 维护模板、从本套派生新业务项目 | [模板初始化](template-initialization.md) |
| React 配置、页面、嵌入、样例和部署前缀 | [前端文档](../frontend/docs/README.md) |
| FastAPI、数据库、SQL Mapper 和构建 | [后端文档](../backend/docs/README.md) |
| 当前实际验证和未验收事项 | [本工程状态](STATUS.md) |

## 来源

- 恢复日期：2026-10-18。
- 原仓库：[percy-source/app-service-platform](https://github.com/percy-source/app-service-platform)。
- 来源提交：`d074d3e40b42b651148fb79ee1e712866fbf3b8c`。
- 按用户要求复用原代码、规范、工具和锁文件，未复制原 .git、私有配置、依赖或生成物；依赖基线未升级。
- 本仓库后续做过路径、端口和构建验证适配，来源提交仅标识原始基线，不能替代当前源码与验收记录。

本索引包含模板专属入口；派生正式业务时需按初始化指南改写，移除模板初始化和原模板状态链接，保留目标自己的开发指南。

跨项目通用要求可查阅 [公共规范库](../../standards/README.md)；本项目自己的初始化、框架/业务规范和契约测试仍由本项目维护。
