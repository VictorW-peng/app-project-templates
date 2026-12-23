# AGENTS.md

Windows 原生操作按 [Windows 入口](windows/README.md) 使用本目录 `windows/*.ps1`；Linux 沿用下文 `.sh`。工具链、配置、数据库与进程身份约束相同，验证记录区分操作系统。

本文件适用于 `java-react-template/backend/`，继承根 `AGENTS.md`。

正式后端开发先阅读[项目开发约定](docs/development.md)；新增接口时阅读[接口、权限与错误码](docs/api.md)，编码前填写[功能设计模板](docs/designs/template.md)。

编写或修改 Java 代码时同时遵循 [`阿里巴巴泰山版 Java 编码规约`](../../standards/java/alibaba-java-taishan-coding-standard.md)。

Spring Boot 的通用写法遵循[基础规范](../../standards/java/spring-boot-common-development-standard.md)，本工程的模块与运行边界以项目开发约定为准。

- 保持 RuoYi Controller -> Service -> Mapper 分层、Spring Security `@PreAuthorize` 权限和异步日志机制。
- 使用原生 MyBatis XML + PageHelper，不引入 MyBatis-Plus 或通用 BaseCRUD。
- 平台主库及 PostgreSQL Mapper 的新增 SQL 必须兼容 PostgreSQL；Oracle 扩展业务使用独立 Oracle Mapper/XML，遵循 [`多数据源接入`](docs/operations/datasources.md)。分页交给 PageHelper，不在 Mapper 手写 MySQL `LIMIT` 方言。
- 数据库结构和初始化数据只作为 `docs/database/` 下的 DBA 输入，任何 Java 配置、测试和 Shell 脚本都不得自动执行。
- 保留的产品范围只有认证、用户/角色/部门/菜单权限、字典、操作日志和登录日志；恢复其他 RuoYi 模块前必须获得用户确认。
- business 业务模块已预建为 `platform-business`，自定义业务包含 Controller、DTO/VO、Assembler、Service、Mapper 与对应测试，全部在该模块按领域开发，先读其 AGENTS.md 和 README；不写入 server、system、core 或 common，不预建其他无实际需求的领域模块。server 只负责应用聚合和现有平台接口，平台通用装配检查不属于具体业务。
- 业务模块遵循 `platform-server -> platform-business -> platform-common`，确需平台模型时才依赖 `platform-system`，禁止反向依赖和循环依赖。
- 业务 Controller、Domain/Mapper/Service、Mapper XML、API 路径及权限码必须遵循 [`业务模块二开标准`](docs/development.md)。
- 新增或修改接口必须遵循 [`后端接口开发标准`](docs/api.md)。删除 `@PreAuthorize` 只表示“登录即可访问”，不代表匿名；无需登录必须显式使用 `@Anonymous` 并完成公开面安全检查。
- 业务异常必须遵循 [`业务错误码标准`](docs/api.md#错误码)，返回稳定 `errorCode`；新业务 Controller 必须使用 Request DTO、Response VO 和显式 Assembler，不直接绑定或返回持久化 Domain。
- 新 HTTP 客户端必须传播 `X-Request-ID`；健康、指标、日志和容量配置遵循[`健康检查与可观测性`](docs/operations/observability.md)。
- 环境变量只由 `.env.local` 模板或部署环境提供，不提交真实凭据。
- `.env*` 必须按运行、数据库、缓存、认证、日志、容量等主题使用中文标题和空行分段；每个变量仍须有紧邻的中文备注，说明用途、单位、默认/必填策略和敏感性，不能用分段标题代替逐项说明。变量变化必须同步 `local`、`test`、`production` 模板及相关运维文档。
- 后端安装、构建和验证使用框架基线 JDK `17.0.20` 和 Maven `3.9.16`；通过当前机器的 `JAVA_HOME` 和 `PATH` 定位工具。脚本默认读取 `java-react-template/backend/.mvn/maven-settings.xml`，使用 `${user.home}/.m2/repository` 和官方 Maven Central 源。版本或仓库升级须在维护者指定的隔离 Linux 环境完成安装、缓存、构建和运行验证，不要求访问特定服务器。
- 依赖、构建、验证、启停和清理使用本目录脚本；`start.sh local` 默认执行 Maven `spring-boot:run` 热启动用于日常开发，`build.sh` 仅用于生成完整 jar、发布前或完整验证。
- 后端行为变化至少运行 `bash ./verify.sh`；缺少 Java/Maven 时做 XML/POM/SQL 静态验证并明确标注限制。

- 共享缓存通过 CACHE_KEY_PREFIX（兼容 REDIS_KEY_PREFIX）隔离命名空间；Redis 实现的顶层 key 由统一 RedisTemplate 处理。业务传逻辑 key，不重复加前缀；不要绕过模板使用原始连接或未配置命名空间的 StringRedisTemplate/Spring Cache。规则见 docs/operations/cache.md。
