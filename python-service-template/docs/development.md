# Python 独立服务开发指南

## 开始开发

读取本工程 AGENTS 与 [能力选择](feature-selection.md)，检查当前实现和未提交变更。正式业务先填写 [功能设计](../../standards/templates/service-feature-design.md)，明确接口、角色、权限、数据、外部依赖及验收；未知字段、认证方案或数据库结构保持待定。

HTTP 装配集中在 src/service_app/application.py，配置在 config.py，CLI 在 __main__.py。业务放 modules/<domain>/，HTTP 路由只处理协议；有实际编排才建立 Service，需要持久化时引入 SQLAlchemy Repository，Session 短生命周期，资源由应用统一关闭。CLI 通过子命令调用同一业务逻辑，业务模块不依赖 FastAPI Request。

## API 与权限

- 正式 API 位于 /api，运维健康位于 /health；参考 greeting 仅 local，不加入 production。替换参考时同步删除对应测试和说明，并增加真实业务测试。
- 功能设计明确匿名、服务身份或用户权限边界；模板没有用户表与权限码，选定方案后再实现，并验证未认证、无权限和允许访问。
- 明确请求、响应、参数上限和错误码；参数错误默认 HTTP 422，资源缺失 HTTP 404，内部错误 HTTP 500，正文为 errorCode。保持正常 HTTP 语义，异常和日志不泄露提交值或配置。
- OpenAPI 从实际 create_app 导出：PYTHONPATH=src <虚拟环境>/bin/python scripts/export_openapi.py local。生产路由集可用 production 参数导出；导出不启动服务。

## 数据和外部依赖

模板不配置数据库、缓存、消息队列或业务数据。新增前确认实际类型与连接方式，配置只保留非敏感占位；SQL 参数化、排序白名单、列表有上限，写入显式事务并设计回滚及并发行为。结构和种子交 DBA，应用启动和默认测试不执行迁移、DDL 或初始化。

外部客户端统一创建、关闭，设置连接/读取超时；重试只用于可安全重试的操作，说明幂等与失败映射。默认测试使用替身，不访问真实业务系统。

## 实现与验证

先实现契约和对应测试，再连接业务和适配层，最后同步配置和文档。在本工程运行 bash service.sh verify；脚本或构建变化另查 Shell 语法、运行包白名单，启停变化验证就绪、重启、停止及错误 PID 拒绝。只运行与变更相称的检查，不扩展前端或手机验收。

纯文档修改只检查链接、旧引用和受影响的契约。更新 STATUS 记录实际执行结果、跳过原因及真实环境边界；外部部署、目标服务管理器与数据库联调单独验收。
