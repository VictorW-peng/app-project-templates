# Python React Template

Windows 原生操作见 [前端脚本](frontend/windows/README.md) 与 [后端脚本](backend/windows/README.md)，Linux 继续使用各程序原 `.sh`。

恢复原 React + FastAPI 企业应用框架，保留认证、RBAC、系统管理、PostgreSQL/Oracle、调度和可观测性。依赖基线沿用来源版本，详情见 [文档和来源](docs/README.md)。

- [前端](frontend/README.md)：默认 8002，保留 runtime JSON，PUBLIC_PATH 统一页面、配置和 API 前缀。
- [后端](backend/README.md)：默认 8000，API/AppState/Repository/Service 分层。
- [业务开发指南](docs/development.md)：CLI、生成器、OpenAPI 与开发提示词。
- [模板初始化指南](docs/template-initialization.md)：仅维护/派生模板时使用。
- [协作规则](AGENTS.md)、[当前状态](docs/STATUS.md)。

前后端在自己的目录使用 build.sh [local|test|production]，默认 production；没有仓库根统一发布层。MCP 位于独立 python-mcp-template 工程，不共享虚拟环境。真实凭据由运行环境注入，数据库结构与种子由 DBA 审核执行。
