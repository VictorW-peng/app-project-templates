# 独立 Java 服务协作规则

Linux 统一使用 `bash service.sh`，Windows 使用 `./service.ps1`，先读 [Windows 说明](scripts/windows/README.md)。两者使用同一构建基线，Windows 状态在 `.runtime/windows/`。

维护仓库内同时遵循上级规则；复制为独立项目后本文件作为项目根契约。本工程是独立 Spring Boot 服务，不继承完整 Java Web 的若依模块规则。派生后按目标事实改写。

- 初始化项目先读 [初始化指南](docs/initialization.md)，确认服务用途、认证归属、API 路径和外部依赖；只询问未决项，记录到 [能力选择](docs/feature-selection.md)。
- 开发功能先读 [开发指南](docs/development.md)，正式业务先填写 [功能设计模板](../standards/templates/service-feature-design.md)。修改前检查 git status、已有接口和测试。
- JDK 17、Maven 3.9.x（构建镜像钉 17.0.20 / 3.9.16）；Spring Boot 基线见 pom.xml，版本调整须单独验证。本工程是单模块，按真实领域组织包，不复制若依组织、菜单、用户库或多模块依赖。
- API 适配只负责协议、参数和响应；业务逻辑进入实际领域 Service，需要数据库时使用独立 Mapper/XML。保持 Controller → Service → Mapper，业务对象不直接充当输入输出模型；不引入 MyBatis-Plus 或通用 BaseCRUD。
- 只允许 local、test、production。业务 API 使用 `/api`，健康 `/health`。本地示例仅 local 注册；生产新增接口须先落实认证与权限设计。
- 数据库、Redis、调度和认证尚未接入，增加前确认能力选择。数据库结构与种子交 DBA；应用、构建、启停和默认测试不得执行 DDL、迁移、种子或自动修复。
- 凭据由运行环境注入；配置模板逐项中文说明。异常返回稳定 errorCode 和正确 HTTP 状态，日志不输出参数、Token、正文或连接串。
- 本地使用 `bash service.sh install`、`verify`、`build production`，启停用 `run local`、`start test`、`status`、`logs`、`restart test` 和 `stop`。先核对进程身份和就绪状态。生产按[运行说明](docs/operations.md)预检，正式发版遵循[交付流程](docs/delivery.md)。
- Maven 使用 `.mvn/maven-settings.xml`，不改全局配置或其他工程的依赖。JVM 运行与常规 Maven 编译无需 Python。源码 `setup`、`update`、首次本地启动向导和 `scripts/release.py` 使用 Python 3.13。
- 行为变化执行 `bash service.sh verify`；接口变化验证路径、输入输出、错误及 /v3/api-docs。构建 package 跳过测试不能代替 verify。
- 实质进展更新 [状态](docs/STATUS.md)，区分自动化与目标验收；外部发布、服务器和数据库操作按对应授权执行。

清理使用 `bash service.sh clean`：仅删除构建产物和检查缓存，保留 `.env`、虚拟环境、运行日志和 PID 诊断；存在 PID 记录时先调用 `bash service.sh stop`。清理脚本拒绝符号链接和越界目标。

跨项目通用要求可查阅 [公共规范库](../standards/README.md)；本项目自己的初始化、框架/业务规范和契约测试仍由本项目维护。

## 项目环境 v2

配置变更同步维护 `startup.json` 的框架或业务输入、中文 `.env.example` 与回归测试。只提交样例，忽略三套私有环境文件、`.startup/` 和运行状态。命令或进程选择 `APP_ENV`，外部文件仅由本组件进程指定 `APP_ENV_FILE`。进程显式值优先，随后为选定文件和声明安全默认。禁止向构建、日志、浏览器和交付包传入私有配置。
