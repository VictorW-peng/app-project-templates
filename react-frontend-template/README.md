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
