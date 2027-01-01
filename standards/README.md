# 通用开发规范

这里维护跨项目可复用的编码、框架基础、数据库通则、认证契约和通用设计模板。项目自己的初始化契约、框架适配、接口/错误码、UI 规范和实际设计保留在各自项目中。

## Java 通用要求

- [Java 通用编码规约](java/alibaba-java-taishan-coding-standard.md)：命名、类型、集合、时间、异常、资源和并发。
- [Spring Boot 通用开发规范](java/spring-boot-common-development-standard.md)：Bean、配置、事务、输入校验、日志与测试的基本职责。

模块归属、认证授权、响应结构、自定义注解、持久化技术和工具链由各 Java 项目自己的规范决定。

## Python 通用要求

- [Python 通用开发规范](python/python-development-standard.md)：命名、类型、导入边界、异常、资源、异步、依赖与测试。

FastAPI 装配、HTTP/CLI 选配、认证和错误协议由各 Python 项目自己的规则决定。

## 数据库通则

- [PostgreSQL 数据库使用规范](database/postgresql-database-standard-v1.1.md)由业务项目按需采用，采用后作为该项目的设计、开发和运维基线。最低 PostgreSQL 14，推荐 17.x。

启动契约 v2 的受控专库使用单一应用账号。第 10.3 节和附录 13.6 的分权示例仅供外管或 DBA 分权部署参考。具体 schema、SQL 加载、DBA 输入与测试由项目维护，禁止直接将通用示例应用于已有库。

## 认证契约

- [应用认证契约 v1](auth-contract.md)：本仓库两个应用后端（Java/Python）对外的统一认证接口。
- [Agent 访问应用 v1](agent-access-v1.md)约定助手如何复核原登录、当前权限和取数范围，并附[共用样例](agent-access-v1.json)。

## 通用设计模板

- [服务功能设计模板](templates/service-feature-design.md)

前端规范（UI 工程、业务功能开发、视觉规范、设计简报）随 `react-frontend-template/docs/standards/` 分发，不保留在本目录。

## 项目专项资料的位置

项目资料的入口是各工程自己的 AGENTS 和 docs/README.md。前端基座的 UI 与模块规范在 react-frontend-template/docs/standards/；两个后端的接口与数据库兼容规则在各自 docs/。

需要公共规范时，通过链接引用本目录；派生与复制策略由项目自己的初始化指南维护。

维护本公共库可执行 `python -m unittest discover standards/tests -v` 检查公共文档。项目自己的初始化、协议和业务契约测试仍从所属项目执行。
