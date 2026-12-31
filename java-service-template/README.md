# Java 独立服务模板（java-service-template）

独立 Spring Boot HTTP 服务模板，单 Maven 模块，无前端基座、平台认证、数据库或 Redis 依赖，适合快速构建旁挂算法、接口适配或独立工具服务。支持 Linux（`bash service.sh`）与 Windows 原生（`./service.ps1`，详见 [Windows 说明](scripts/windows/README.md)）双端一致的开发与构建流程。

## 定位与技术基线

- **核心基线**：JDK 17、Maven 3.9.x（构建镜像固定 `17.0.20` / `3.9.16`）、Spring Boot `4.0.3`。
- **端口与端点**：默认监听端口 `15013`，健康检查路径 `/health`；`local` 环境另提供示例端点 `/api/example/greeting?name=Ada` 与 `/v3/api-docs`（`test` 与 `production` 自动关闭）。
- **源码结构**：默认根包 `src/main/java/com/example/service`，按 `api`、`config` 与业务领域组织，保持单模块简洁边界。

## 独立源码首次运行

本机需提前安装 Git、Python 3.13、JDK 17 与 Maven 3.9.x。在当前工程根目录执行：

- **准备配置与依赖**：运行 `./service.ps1 setup local`（Windows）或 `bash service.sh setup local`（Linux）。命令会按 `startup.json` 生成被 Git 忽略的 `.env.local`、`.env.test`、`.env.production` 并安装依赖，保留已有配置，不启动服务。
- **拉取更新后同步环境**：运行 `./service.ps1 update local` 或 `bash service.sh update local`。命令会按 `startup.json` 补齐新增默认配置项与注释槽位（不覆盖手工值），并在 Maven 输入变化时自动更新依赖与 JAR，不启动服务。
- **直接启动服务**：运行 `start local`（后台）或 `run local`（前台）。如缺少本地私有环境文件或初始化尚未完成，脚本会自动补全配置并校验后启动。

> 若当前处于初始化器装配的多组件项目，请使用业务仓库根目录的 `scripts/dev.ps1` / `scripts/dev.sh`。当显式设置了 `APP_ENV_FILE` 时，脚本沿用外部配置文件，不再执行 `setup` 或 `update`。私有环境文件不得提交到 Git。

## 日常命令与容器构建

| 操作 | Linux | Windows |
| --- | --- | --- |
| 安装依赖与编译 | `bash service.sh install` | `./service.ps1 install` |
| 完整校验与测试 | `bash service.sh verify` | `./service.ps1 verify` |
| 前台运行 / 后台启动 | `bash service.sh run local` / `start local` | `./service.ps1 run local` / `start local` |
| 状态查看 / 停止服务 | `bash service.sh status` / `stop` | `./service.ps1 status` / `stop` |
| 生产打包（跳过测试） | `bash service.sh build production` | `./service.ps1 build production` |

无需在宿主机预编译 JAR，可直接从源码构建并运行生产配置的隔离容器实例：

```bash
docker build -t java-service-template:local .
docker compose up -d --build
```

## 文档导航

- [文档入口](docs/README.md)
- [初始化指南](docs/initialization.md)
- [能力选择](docs/feature-selection.md)
- [开发指南](docs/development.md)
- [运行说明](docs/operations.md)
- [交付流程](docs/delivery.md)
- [工程状态](docs/STATUS.md)
- [开发协作规则](AGENTS.md)
