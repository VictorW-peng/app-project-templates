# Java 应用后端状态

更新于 2026-12-23。

## 当前实现

- Spring Boot 4 认证基座保留五个 Maven 模块、`/api/auth/*`、PostgreSQL 主库、可选 Oracle 和 Redis 或数据库缓存。DBA 独立负责结构与种子。
- 统一入口 `service.sh` 和 `service.ps1` 管理开发 JAR。Linux 支持生产检查和运行，交付 `app.jar`。Dockerfile 从父子 POM 和源码构建，容器使用 JRE 17、15011 端口和 `/app/data` 持久卷。
- 三套环境各自选择 APP_ENV，认证配置分项读取。预检拒绝缺少必需凭据或未替换的占位值。就绪以 `/api/actuator/health/readiness` 为准。

## 最近验证

- Windows 11，PowerShell 5.1，独立副本临时使用 Microsoft JDK 17.0.20、Maven 3.9.16 和本机离线依赖。通过 `./service.ps1 install`、`verify` 和 `build production`。Windows 控制脚本 21 项通过，Mapper 检查通过，Maven 共 49 项，43 项通过，6 项真实数据库或缓存集成测试跳过，含 9 项通过的 AuthControllerContractTest。未修改系统默认工具链。
- WSL CentOS 10 通过 Bash 语法、Linux 控制契约、Compose 配置解析与无真实凭据的配置预检。缺少凭据的场景按预期拒绝。
- WSL CentOS 10 使用原生 Git 2.52.0 通过 7 项发布契约测试，临时业务仓按真实标签导出本工程源码成功。
- Linux 断网容器使用 JDK 17.0.20、Maven 3.9.16 和只读依赖仓，通过 `bash service.sh install`、`verify`、`build production`。Maven 测试 43 项通过，6 项真实数据库或缓存集成测试跳过。原生包使用隔离的测试参数通过配置预检。
- 同一工具链下，临时业务仓通过 `scripts/release.py --artifact source` 从 v1.0.0 生成原生包。解压后 `install production` 通过，`check production` 如期拒绝未配置的生产参数。
- WSL Docker 29.9.3 在独立源码副本执行 `docker build` 成功。镜像从 Maven Central 解析父项目和五个模块的依赖后编译。最终镜像的断网 `check` 拒绝占位凭据和不可写的上传目录，提供隔离的测试值后通过预检。此项未启动 Spring 或访问真实数据库。

- 临时业务仓从 v1.0.0 执行 `scripts/release.py --artifact image`，导出镜像和 Compose 目录。`prepare --load` 成功，`check` 拒绝未配置的生产环境，提供隔离测试参数后通过。两个一次性容器共用本次创建的上传卷，前一个写入的测试文件可在后一个中读取。未接入真实业务数据。

## 待验收

- Linux 镜像和目标机 JAR 的真实启动、两类探针与依赖故障行为、前端认证联调、升级后文件持久性及回退。真实数据库、缓存和外部服务未连接。
