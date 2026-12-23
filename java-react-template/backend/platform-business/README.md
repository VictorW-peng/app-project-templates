# business 自定义业务模块

以后自定义的 Java 业务统一在本模块开发。显示名称为 **business**，Maven 坐标 `com.platform:platform-business`，根包 `com.platform.business`。已完成父工程聚合、依赖版本管理和 server 接线，随后台一起运行。当前生产源码仍是业务模块骨架，具体业务接口、字段、权限和 DBA 输入须由真实需求定义。

## 从哪里开始

1. 阅读[模块 AGENTS.md](AGENTS.md)和[后端开发约定](../docs/development.md)，按模块边界开发。
2. 复制 [功能设计模板](../docs/designs/template.md) 到 `java-react-template/backend/docs/designs/<feature>.md`，确定实际需求、角色、数据源、字段、接口、事务和验收条件。
3. 在业务根包下新增真实领域目录，按下表分层；先检查已有业务或草稿，不预设新的业务对象、接口或数据库表。

## 代码放置

下列 `<domain>` 为实际领域名，按需求创建；同一领域的多个表/功能共享模块，不逐表拆模块。

| 内容 | 路径（相对于 backend） |
| --- | --- |
| 持久化 Domain | `platform-business/src/main/java/com/platform/business/<domain>/domain/` |
| Request DTO / 查询条件 | 同领域 `domain/request/` |
| Response VO | 同领域 `domain/vo/` |
| 显式 Assembler | 同领域 `assembler/` |
| Service 接口与实现 | 同领域 `service/`、`service/impl/` |
| Mapper 接口 | 同领域 `mapper/` |
| 稳定领域错误码 | 同领域 `error/` |
| 外部系统适配（有真实需求时） | 同领域 `integration/` |
| MyBatis XML | `platform-business/src/main/resources/mapper/business/<domain>/` |
| 业务单元/Mapper 测试 | `platform-business/src/test/java/com/platform/business/<domain>/` |
| HTTP Controller | `platform-business/src/main/java/com/platform/business/<domain>/controller/` |
| Controller/权限测试 | `platform-business/src/test/java/com/platform/business/<domain>/controller/` |
| 业务设计、DBA 输入 | `docs/designs/`、`docs/database/` |

Controller 与完整业务实现都在 business，负责请求校验、权限、审计和响应转换；业务规则与事务在同领域 Service。business 不引用 server 的类型。server 仅聚合启动，不再承载自定义业务 Controller。前端页面仍在 `java-react-template/frontend/src/modules/<feature>/`，DBA 输入仍集中在 `java-react-template/backend/docs/database/`，不混入 Java 启动过程。

## 依赖与公共能力

```text
platform-server → platform-business → platform-common
```

业务模块不依赖 core/server。直接声明 `spring-boot-starter-webmvc` 和 `springdoc-openapi-starter-webmvc-api`，提供 Controller、MVC 与 OpenAPI 编译能力；沿用现有 Spring Boot/Springdoc 基线，不新增版本。确需用户、部门等平台能力时再增加 system 依赖并调用平台 Service，避免跨模块调用 Mapper。测试依赖 `spring-boot-starter-test` 仅在 test scope。

统一启动类位于 `com.platform`，已覆盖 business 组件；Mapper/别名/XML 扫描保持原规则。Springdoc 现有 system 分组同时扫描 `com.platform.web.controller` 与 `com.platform.business`，保持原文档地址。认证、方法权限、审计切面和全局异常处理与 Controller 所在 Maven 模块无关，统一应用中继续复用。不添加业务启动类、独立连接池或第二套安全配置。

复用平台认证、权限、数据范围、统一响应、PageHelper、字典、日志、异常及 HTTP Request ID；不另造通用 CRUD、BaseMapper、Result、数据源或线程池。不预建独立业务服务或空领域模块。

## 接口、数据源和事务

- Controller 路径 `/business/<resource>`，实际 HTTP 地址加现有 `/api` 前缀；权限 `business:<resource>:<action>` 与菜单、按钮一致。
- 新接口使用 Request DTO、Response VO 和显式 Assembler；详细规则见 [接口标准](../docs/api.md) 与 [错误码标准](../docs/api.md#错误码)。
- PostgreSQL 为默认主库，持久化 Service 显式标注 `@DataSource(DataSourceType.MASTER)`；Oracle Service 显式标注 `@DataSource(DataSourceType.ORACLE)`。后者需要受控配置启用。
- 一个 Service 本地事务只访问同一数据源；跨库调用由无事务编排层分别调用独立 Service 事务，补偿/幂等按实际需求设计。完整限制见 [多数据源接入](../docs/operations/datasources.md)。
- 数据库 SQL 必须匹配实际数据源；同领域需同时访问两种库时，用不同 Mapper 接口名与 XML namespace（例如 `.../mapper/` 下按库区分接口名），不共享跨库二级缓存。
- 不在业务启动或测试中建表、迁移、写种子；DBA 输入集中到 `java-react-template/backend/docs/database/`。

## 验证与运行

在 `java-react-template/backend/` 使用项目脚本：

```bash
bash ./install.sh
bash ./verify.sh
bash ./start.sh local
```

依赖准备后日常不需重复 install；模块 POM 有变化时重新 install，再执行 build。完整打包使用 `bash ./build.sh`；重启/停止使用 `bash ./restart.sh local`、`bash ./stop.sh`。本模块没有独立启动类或端口，继承项目的 local/production 配置。

新增功能验证正常/异常业务规则、事务回滚、数据范围、目标数据库 SQL 和普通用户 401/403/成功场景。API 变化从 Springdoc 同步前端 OpenAPI 快照。没有实际业务逻辑时不添加虚构接口或占位测试。

模块验证同时检查业务 Controller 的 HTTP 发现、方法权限和既有 OpenAPI 分组扫描。测试探针只放在测试源码中，不注册为生产业务接口；模块随 server 发布，不单独管理进程或端口。
