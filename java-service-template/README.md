# Java Service Template

Linux 入口为 `bash service.sh`，Windows 入口为 `./service.ps1`，详见 [Windows 说明](scripts/windows/README.md)。

独立 Spring Boot HTTP 服务模板，单 Maven 模块，无 React、若依管理体系、数据库或 Redis 依赖。工具链沿用仓库 JDK 17 / Maven 3.9.x（构建镜像钉 17.0.20 / 3.9.16），Spring Boot 4.0.3。

- [文档入口](docs/README.md)
- [初始化新项目](docs/initialization.md)
- [能力选择](docs/feature-selection.md)
- [开发规则](AGENTS.md)

## 本地开发

在本工程目录执行以下命令。Windows 请将 `bash service.sh` 换为 `./service.ps1`。

```bash
bash service.sh install
bash service.sh verify
bash service.sh build production
bash service.sh start local
bash service.sh status
bash service.sh stop
```

默认端口 15013，健康路径 `/health`。仅 local 提供 `/api/example/greeting?name=Ada` 和 `/v3/api-docs`。

源码可直接执行 `docker build -t java-service-template:local .`，也可在端口空闲时用 `docker compose up -d --build` 启动生产配置的隔离实例。无需现有 JAR、Git 标签或业务清单。

`build` 跳过测试。原生包、环境变量、日志和生产预检见 [运行说明](docs/operations.md)。从业务标签打包和回退见 [交付流程](docs/delivery.md)。已执行的检查见 [工程状态](docs/STATUS.md)。
