# 领域术语索引

按工程查找术语。表中路径相对于仓库根目录，术语表按需创建。架构决策记录位于各工程的 `docs/adr/`，使用方式见[领域文档](.agents/docs/domain.md)。

| 上下文 | 术语表路径 | 职责 |
| --- | --- | --- |
| [前端基座](react-frontend-template/docs/README.md) | `react-frontend-template/GLOSSARY.md` | 提供可插拔前端基座和业务模块接入能力 |
| [Java 应用后端](java-backend-template/docs/README.md) | `java-backend-template/GLOSSARY.md` | 使用 Spring Boot 提供应用认证和业务接口 |
| [Python 应用后端](python-backend-template/docs/README.md) | `python-backend-template/GLOSSARY.md` | 使用 FastAPI 提供应用认证和业务接口 |
| [Java 独立服务](java-service-template/docs/README.md) | `java-service-template/GLOSSARY.md` | 提供独立的 Spring Boot 服务 |
| [Python 独立服务](python-service-template/docs/README.md) | `python-service-template/GLOSSARY.md` | 提供独立的 HTTP 服务或命令行工具 |

## 工程关系

- 完整 Web 应用由前端基座和一个应用后端组成。Java 与 Python 应用后端遵循同一份[认证契约](standards/auth-contract.md)。
- Agent 等 AI 能力通过[模块契约](react-frontend-template/docs/module-contract.md)接入前端基座，相关服务通过 `/api/auth/me` 获取基座身份。
- 算法或工具可以采用独立服务模板单独部署。独立服务模板不自带应用后端的认证能力。
