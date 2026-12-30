# Java Service Template

Linux 入口为 `bash service.sh`，Windows 入口为 `./service.ps1`，详见 [Windows 说明](scripts/windows/README.md)。

独立 Spring Boot HTTP 服务模板，单 Maven 模块，无 React、若依管理体系、数据库或 Redis 依赖。工具链沿用仓库 JDK 17 / Maven 3.9.x（构建镜像钉 17.0.20 / 3.9.16），Spring Boot 4.0.3。

- [文档入口](docs/README.md)
- [初始化新项目](docs/initialization.md)
- [能力选择](docs/feature-selection.md)
- [开发规则](AGENTS.md)

## 独立源码首次运行

在组件目录执行 `./service.ps1 setup local`（Windows）或 `bash service.sh setup local`（Linux）。省略环境时默认 `local`。本机向导需要 Git、Python 3.13 和本工程原有工具链。Windows 从 PATH 查找 `python`，Linux 优先使用 `python3.13`，再尝试 `python3`。

准备 IDE 时只需执行 `setup`。它按 `startup.json` 补齐私有文件 `.env.local`、`.env.test`、`.env.production` 并安装依赖，不连接数据库或启动服务。保留已有配置，仅为本地环境交互补值。非交互缺项时按提示补齐再重试。不要提交私有文件，也不要向向导传入首管或迁移凭据。

拉取模板新提交后可执行 `./service.ps1 update local` 或 `bash service.sh update local`。它按 `startup.json` 安全补齐三套私有文件的新增默认值与按环境注释槽位（保留原注释、显式值、空值、自定义键、过期项和口令，不把进程值落盘，旧键按名称提示，禁止键/重复/冲突/Git 不安全写前拒绝），并通过既有 `install` 入口仅在 Maven 输入变化时重装，保留快速 JAR 复用，不 `git pull`、不升级依赖、不启动服务。

也可直接执行 `start local`（后台）或 `run local`（前台）。独立 Git 检出缺少任一环境文件或存在 `.startup/setup-local.pending` 时会自动继续初始化；已有三套文件且无待完成标记时仅做安全补齐与校验，不重装依赖。失败后修正问题，重试原命令。已装配的项目使用根入口。设置了 `APP_ENV_FILE` 时沿用外部配置，不能执行 `setup` 或 `update`。测试、生产及 `restart` 不触发向导。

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
