# Python 独立服务文档

| 入口 | 用途 |
| --- | --- |
| [交付说明](delivery.md) | 标签发布、原生部署、镜像导入与回退 |
| [Windows 指南](../scripts/windows/README.md) | PowerShell 入口与本机状态 |
| [初始化指南](initialization.md) | 从模板建立业务项目、复制边界及身份改写 |
| [能力选择](feature-selection.md) | 明确 HTTP/CLI 模式、认证、数据存储与外部依赖 |
| [开发指南](development.md) | 分层、API、错误码、数据与测试约定 |
| [功能设计模板](../../standards/templates/service-feature-design.md) | 正式业务开发前填写 |
| [运行说明](operations.md) | 工具链、配置、启停、CLI 与交付边界 |
| [状态记录](STATUS.md) | 实际验证结果与待办事项 |

源码入门与修改规则分别见 [工程说明](../README.md) 和 [AGENTS](../AGENTS.md)。

跨项目通用要求可查阅 [公共规范库](../../standards/README.md)；本项目自己的初始化、框架/业务规范和契约测试仍由本项目维护。
