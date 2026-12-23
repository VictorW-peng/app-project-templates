# React 前端基座（react-frontend-template）

可插拔 React 前端工程基座：认证、权限、运行时配置、HTTP、错误、可观测、嵌入协议与极简应用壳
沉淀为平台层，业务能力以模块接入。实现 `standards/auth-contract.md` 的 `/api/auth/*`，
可直接挂载 agent 对话模块等外部能力（见 [宿主契约](docs/host-contract.md)）。

- 使用指南：[docs/guide.md](docs/guide.md)
- 模块契约：[docs/module-contract.md](docs/module-contract.md)
- 宿主契约：[docs/host-contract.md](docs/host-contract.md)
- 内置规范：[docs/standards/](docs/standards/)

## 环境与端口

| 项 | 值 |
| --- | --- |
| 本地端口 | 15010 |
| 默认后端代理 | `http://127.0.0.1:15011`（Java）；Python 项目 15012 |
| agent 代理 | `AGENT_PROXY_TARGET` 非空时启用 `/api/agent/` |

## 验证

```bash
npm run api:check && npm run lint && npm run lint:styles && npm test && npm run build
```

路由或入口变化追加 `npm run test:e2e`。安装与启停使用目录脚本（`install.sh`、`start.sh`、`stop.sh`）。