# Java React Template

Windows 原生操作见 [前端脚本](frontend/windows/README.md) 与 [后端脚本](backend/windows/README.md)，Linux 继续使用各程序原 `.sh`。

采用原完整版，保留若依用户、角色、部门、岗位、菜单、字典、参数与日志体系；业务统一进入 backend/platform-business。Java 17/Spring Boot 与 React/Ant Design 的基线保持原状。

- [文档入口](docs/README.md)：开发流程、能力选择及各层规范。
- [前端](frontend/README.md)：默认 8001，在自己的目录 build.sh production。
- [后端](backend/README.md)：默认 8080/api，在自己的目录 build.sh；完整验证 verify.sh。
- [协作规则](AGENTS.md)、[当前状态](docs/STATUS.md)。

前后端分别构建，无仓库根聚合发布。普通自定义业务统一在 platform-business 开发，运行配置与生产部署由对应交付项目管理。
