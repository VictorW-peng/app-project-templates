# Python 工程 React 前端

React + TypeScript + Vite + Ant Design，面向本套后端。开发端口 8002；页面和 API 前缀由 PUBLIC_PATH 对应部署根。

```bash
bash ./install.sh
bash ./start.sh local
bash ./restart.sh local
bash ./stop.sh
bash ./build.sh production
```

在本目录执行，构建产物为 dist/。各工程分别构建，没有仓库根发布层；依赖、生成物和真实配置不跨系统复制。

- [文档索引](docs/README.md)：使用、配置、验证、设计与示例。
- [详细使用指南](docs/guide.md)：命令、路由、OpenAPI、VS Code、嵌入边界和构建。
- [AI UI 设计与样式标准](../../standards/frontend/ai-ui-design-engineering-standard.md)。
- [业务开发标准](../../standards/frontend/ai-feature-development-standard.md)。
- [协作规则](AGENTS.md)：接口客户端、权限、样式与操作约束。
