# 独立 Java 服务协作规则

Windows 原生操作使用 [windows/](windows/README.md) 中的同名 PowerShell 入口，Linux 沿用下文 `.sh`；两者保持 JDK/Maven 基线与数据库边界，Windows 进程记录在 `.runtime/windows/`。

维护仓库内同时遵循上级规则；复制为独立项目后本文件作为项目根契约。本工程是独立 Spring Boot 服务，不继承完整 Java Web 的若依模块规则。派生后按目标事实改写。

- 初始化项目先读 [初始化指南](docs/initialization.md)，确认服务用途、认证归属、API 路径和外部依赖；只询问未决项，记录到 [能力选择](docs/feature-selection.md)。
- 开发功能先读 [开发指南](docs/development.md)，正式业务先填写 [功能设计模板](../standards/templates/service-feature-design.md)。修改前检查 git status、已有接口和测试。
- JDK 17.0.20、Maven 3.9.16；Spring Boot 基线见 pom.xml，版本调整须单独验证。本工程是单模块，按真实领域组织包，不复制若依组织、菜单、用户库或多模块依赖。
- API 适配只负责协议、参数和响应；业务逻辑进入实际领域 Service，需要数据库时使用独立 Mapper/XML。保持 Controller → Service → Mapper，业务对象不直接充当输入输出模型；不引入 MyBatis-Plus 或通用 BaseCRUD。
- 只允许 local、test、production。业务 API 使用 `/api`，健康 `/health`。本地示例仅 local 注册；生产新增接口须先落实认证与权限设计。
- 数据库、Redis、调度和认证尚未接入，增加前确认能力选择。数据库结构与种子交 DBA；应用、构建、启停和默认测试不得执行 DDL、迁移、种子或自动修复。
- 凭据由运行环境注入；配置模板逐项中文说明。异常返回稳定 errorCode 和正确 HTTP 状态，日志不输出参数、Token、正文或连接串。
- 使用本工程 install.sh、verify.sh、build.sh 和 start.sh local、restart.sh local、stop.sh。保留 PID、启动时间、目录和进程标记核验；生产运行交外部服务管理器。
- Maven 源使用 .mvn/maven-settings.xml，不改全局配置或其他工程的依赖；源码和构建不依赖 Python、React 或仓库根脚本。
- 行为变化执行 verify.sh；接口变化验证路径、输入输出、错误及 /v3/api-docs。构建 package 跳过测试不能代替 verify。
- 实质进展更新 [状态](docs/STATUS.md)，区分自动化与目标验收；外部发布、服务器和数据库操作按对应授权执行。

清理使用 `bash ./clean.sh`：仅删除构建产物和检查缓存，保留 `.env`、虚拟环境、运行日志和 PID 诊断；存在 PID 记录时先调用 stop.sh。清理脚本拒绝符号链接和越界目标。

跨项目通用要求可查阅 [公共规范库](../standards/README.md)；本项目自己的初始化、框架/业务规范和契约测试仍由本项目维护。
