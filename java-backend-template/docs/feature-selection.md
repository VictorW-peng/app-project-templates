# 项目能力选配

## 固定能力

认证、成员与角色授权、统一错误处理、请求追踪、基础健康检查、数据库事务与分页随基座保留。自定义业务进入 `app-business`。

## 仍需确认的选项

| 选项 | 给用户的选择与说明 | 当前实现边界 |
| --- | --- | --- |
| 缓存后端 | Redis / PostgreSQL 数据库缓存 / 待定。已有 Redis 或状态访问较频繁时优先保留 Redis；希望减少组件的小型项目可评估数据库缓存。状态存储必须保留。 | `CACHE_TYPE=redis\|database`；新项目 local 默认 database，test 和 production 保留 redis，已有配置不变。受控修订 `V1` 已含缓存表，外管库由 DBA 准备，真实并发与容量验证仍待补；切换需所有实例一致并让用户重新登录。 |
| Oracle 扩展库 | 需要 / 不需要 / 待定。只在业务访问 Oracle 时启用；独立连接池和凭据，基座主库仍为 PostgreSQL。 | `ORACLE_ENABLED` 默认 false；Oracle 驱动仍在依赖中，不启用连接不等于驱动已从包中排除。 |
| Python 能力服务 | 需要 / 不需要 / 待定。Java 需要调用 AI、解析、算法等 Python 内部接口时选用；需要独立 Python 环境和服务维护。无相关业务时建议不启用。 | `PYTHON_SERVICE_ENABLED` 应用默认 false，三套声明默认值均为 false；接入兼容外部 worker 时在目标环境显式置 true 并注入地址与令牌，Java 构建不打包 Python。 |

## 约定

- 环境只允许 local、test、production，不把能力组合扩展为新运行环境。
- PostgreSQL 主库按[启动说明](startup.md)经 `prepare` 或 `db-migrate` 运行受控 Flyway 修订，已绑定专库冷启动时 `local` 默认 `auto`，`test` 与 `production` 默认 `validate`。外管库及 Oracle 由 DBA 管理。安装、构建、离线检查、探针和默认测试不写库。
- 选配区分配置关闭、构建排除和源码裁剪；任何裁剪先核对引用并完成构建与测试验证，不以删除页面代替功能下线。
- 派生项目的使用方式、身份、路径与验收边界按[使用与派生指南](project-guide.md)记录；未决项保持待定，不把模板默认值写成新项目负责人决定。落实情况与验证见[当前状态](STATUS.md)。
