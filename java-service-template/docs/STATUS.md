# Java 独立服务状态

更新于 2026-12-23。

## 当前实现

- 2026-12-28，启动声明 v1 标记本模板无需数据库和首管。独立服务不继承应用身份配置。

- Spring Boot 4 单模块 HTTP 服务，无数据库和缓存。默认 15013，test 与 production 只提供 `/health`。
- Linux 与 Windows 分别使用 `service.sh` 和 `service.ps1`。开发启动打包后运行单 JVM。Linux 可直接运行已交付的 `app.jar`，也可从源码构建生产镜像。
- 可复制范围及清单维护见[初始化指南](initialization.md)。构建与运行要求见[运行说明](operations.md)。

## 最近验证

- Windows 11，PowerShell 7，使用本机 JDK 17.0.12 与 Maven 3.9.9 复验。工具链门禁已放宽为 JDK 17 与 Maven 3.9.x，构建镜像仍钉 17.0.20 / 3.9.16。`install`、`verify`（控制脚本 21 项、Java 6 项）与 `build production` 通过；`start local` 就绪 15013，`/health` UP、示例接口缺参 422、带参 200、404 `errorCode`、`/v3/api-docs` 两路径，`stop` 正常。
- Windows 11，PowerShell 5.1，独立副本临时使用 Microsoft JDK 17.0.20、Maven 3.9.16 和本机离线依赖。通过 `./service.ps1 install`、`verify`、`build production`，控制脚本 21 项和 Java 6 项通过，含 EnvironmentGuardTest、LocalApiTest 与 ProductionApiTest。PowerShell 7 复验 `verify` 也通过。未修改系统默认工具链。
- Windows 使用测试端口 25713 验证 `start test`、`status`、`restart test`、`/health`、`stop`。运行时拒绝 `restart production`，原实例仍健康。
- WSL CentOS 10 通过 Bash 语法、Linux 控制契约、生产配置契约、清理契约和 Compose 配置解析。
- WSL CentOS 10 使用原生 Git 2.52.0 通过 7 项发布契约测试，临时业务仓按真实标签导出本工程源码成功。
- Linux 断网容器使用 JDK 17.0.20、Maven 3.9.16 和只读依赖仓，通过 `bash service.sh install`、`verify`、`build production`，原生包解压后无需 Maven 即可启动。
- WSL 临时业务仓通过 Git 2.52.0 和 `scripts/release.py --artifact source` 从 v1.0.0、v1.0.1 两个标签分别生成原生包。解压后逐版执行 `install production`，按 v1.0.0 → v1.0.1 → v1.0.0 验证 `check production`、`start production`、`status`、`/health` 与 `stop`，全部通过。
- WSL Docker 29.9.3、Compose 5.7.1 在独立源码副本执行 `docker build` 和 `docker compose up -d --build --wait` 成功。镜像直接从 Maven Central 解析依赖，生产健康检查通过，`127.0.0.1:15013/health` 返回 UP，示例与 `/v3/api-docs` 均返回 404。另用断网运行层确认 `check` 拒绝环境冲突。
- WSL 原生 Git 2.52.0 的临时业务仓通过 `scripts/release.py --artifact image` 从 v1.0.0、v1.0.1 构建并离线导出镜像。两版 `prepare --load`、`check` 和 `activate` 通过。B 配置缺失时拒绝激活，A 仍可访问。切换到 B 后模拟健康探针故障，重新激活 A，`/health` 通过。

## 待验收

- 当前模板没有真实业务和认证集成。镜像仓库拉取、生产网络和目标主机部署另行验收。
