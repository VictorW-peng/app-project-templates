# React 前端基座（react-frontend-template）

可插拔 React 前端工程基座：认证、权限、运行时配置、HTTP、错误、可观测、嵌入协议与极简应用壳
沉淀为基座层，业务能力以模块接入。实现 `standards/auth-contract.md` 的 `/api/auth/*`，
可直接挂载 agent 对话模块等外部能力（见 [宿主契约](docs/host-contract.md)）。

内置清透秩序蓝（Precision Hybrid）Agentic UI 设计系统与 6+6 白盒组件，统一适配 Java 应用后端（默认 `15011`）、Python 应用后端（`15012`）及轻量 Agent 同端口服务（`15016`）。通过本地账号密码登录后进入只读工装台账，获授权者可从用户菜单管理成员和角色。派生应用先按[接口同步说明](docs/guide.md#派生后同步接口)更新前端快照。

- 使用指南：[docs/guide.md](docs/guide.md)
- 模块契约：[docs/module-contract.md](docs/module-contract.md)
- 宿主契约：[docs/host-contract.md](docs/host-contract.md)
- 内置规范：[docs/standards/](docs/standards/)
- [Windows 入口](scripts/windows/README.md) · [构建与正式发布](docs/delivery.md) · [验证状态](docs/STATUS.md)

## 环境与端口

| 项 | 值 |
| --- | --- |
| 本地端口 | 15010 |
| 默认后端代理 | `http://127.0.0.1:15011`（Java 默认，可切换 Python `15012` 或轻量 Agent `15016`） |
| agent 代理 | `AGENT_PROXY_TARGET` 非空时启用 `/api/agent/` |

## 独立源码首次运行

在组件目录执行 `./service.ps1 setup local`（Windows）或 `bash service.sh setup local`（Linux）。省略环境时默认 `local`。本机向导需要 Git、Python 3.13 和本工程原有工具链。Windows 从 PATH 查找 `python`，Linux 优先使用 `python3.13`，再尝试 `python3`。

准备 IDE 时只需执行 `setup`。它按 `startup.json` 补齐私有文件 `.env.local`、`.env.test`、`.env.production` 并安装依赖，不连接数据库或启动服务。保留已有配置，仅为本地环境交互补值。非交互缺项时按提示补齐再重试。不要提交私有文件，也不要向向导传入首管或迁移凭据。

拉取模板新提交后可执行 `./service.ps1 update local` 或 `bash service.sh update local`。它按 `startup.json` 安全补齐三套私有文件的新增默认值与按环境注释槽位（不覆盖原注释、显式值、空值、自定义键、过期项和口令，不把进程值落盘，旧键按名称提示，禁止键/重复/冲突/Git 不安全写前拒绝），并通过既有 `install` 入口仅在依赖元数据变化时重装，不执行 `git pull`、不升级依赖锁、不启动服务。

也可直接执行 `start local`（后台）或 `run local`（前台）。独立 Git 检出缺少任一环境文件或存在 `.startup/setup-local.pending` 时会自动继续初始化；已有三套文件且无待完成标记时仅做安全补齐与校验，不重装依赖。失败后修正问题，重试原命令。已装配的项目使用根入口。设置了 `APP_ENV_FILE` 时沿用外部配置，不能执行 `setup` 或 `update`。测试、生产及 `restart` 不触发向导。

## 本地运行与验证

```bash
bash service.sh install
bash service.sh verify
bash service.sh build production
bash service.sh start local
bash service.sh status
bash service.sh stop
```

Windows 使用 `.\service.ps1` 加相同子命令。路由或入口变化追加 `npm run test:e2e`。
Linux 可直接从源码 `docker compose up -d --build`，也可 `bash service.sh install production` 后用本应用的 Nginx 运行。配置、代理与回退见[指南](docs/guide.md)。
