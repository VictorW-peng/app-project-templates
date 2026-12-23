# 通用开发规范

这里仅维护跨项目可复用的编码、框架基础、数据库通则和 UI 规范，以及通用空白设计模板。项目自己的初始化契约、框架适配、接口/错误码、业务模块、数据库兼容实现和实际设计继续保留在该项目中。

通用规范提供基础要求，具体项目通过自己的 AGENTS 和专项文档声明采用范围、技术选择及例外。公共目录不替项目定义初始化流程或业务契约。

## Java 通用要求

- [Java 通用编码规约](java/alibaba-java-taishan-coding-standard.md)：命名、类型、集合、时间、异常、资源和并发。
- [Spring Boot 通用开发规范](java/spring-boot-common-development-standard.md)：Bean、配置、事务、输入校验、日志与测试的基本职责。

模块归属、认证授权、响应结构、自定义注解、持久化技术和工具链由各 Java 项目自己的规范决定。

## Python 通用要求

- [Python 通用开发规范](python/python-development-standard.md)：命名、类型、导入边界、异常、资源、异步、依赖与测试。

FastAPI 装配、HTTP/CLI 选配、MCP Tool/Schema、认证和错误协议仍由各 Python 项目自己的规则决定。

## 数据库通则

- [PostgreSQL 数据库使用规范](database/postgresql-database-standard-v1.1.md)：公司业务项目可选用的数据库设计与开发通则。

具体项目的数据库类型、Schema、双库兼容、SQL 加载、DBA 输入和测试契约由项目自行维护，不能根据通用示例修改真实数据或既有结构。

## 通用前端与 UI 规范

- [企业应用前端技术栈选型决策](frontend/enterprise-frontend-stack-decisions.md) 说明业务单页应用可沿用的技术、选择依据，以及认证、嵌入和部署等需要项目自行决定的事项。
- [AI UI 设计与样式工程标准](frontend/ai-ui-design-engineering-standard.md)
- [AI 业务功能开发标准](frontend/ai-feature-development-standard.md)
- [芯境 V2.1 对外 UI 规范](ui/xinjing-integrated-ai-app-ui-standard-20260604.md)
- [芯境 V3.2 HTML 通用参考](ui/xinjing-integrated-ai-app-ui-standard-v3.2.html)

各项目是否采用某个视觉规范、如何映射组件/Token，以及本项目的导航、认证和交互限制，均由本项目 AGENTS 和落地文档确定。例如 Java 模板的 V3.2 项目适配文档仍保留在该项目的 frontend/docs/standards/。

## 通用空白设计模板

- [AI UI 设计简报](templates/frontend/ai-ui-design-brief.md)
- [服务功能设计模板](templates/service-feature-design.md)

只共享不带具体业务与框架绑定的空白模板；项目专用蓝图、功能设计模板和填写完成的设计仍属于项目。

## 项目专项资料的位置

项目资料的入口仍是各工程自己的 AGENTS 和 docs/README.md。Java 完整版的若依、企业级落地、业务模块、接口和错误码标准，Python 的 FastAPI/SQLMapper/数据库兼容规则，以及各项目初始化指南和契约测试均留在原项目。

需要公共规范时，通过链接引用本目录；派生与复制策略由项目自己的初始化指南维护。完整模板仓库交付时，携带根规范库一份，运行代码与生产产物不依赖它。

维护本公共库可执行 `python -m unittest discover standards/tests -v` 检查公共文档。项目自己的初始化、协议和业务契约测试仍从所属项目执行。
