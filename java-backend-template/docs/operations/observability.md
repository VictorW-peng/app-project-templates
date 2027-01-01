# 后端健康检查与可观测性

所有路径都位于应用 `/api` 上下文中。

| Endpoint | 访问策略 | 用途 |
| --- | --- | --- |
| `/api/actuator/health` | 匿名，仅状态 | 应用总体健康 |
| `/api/actuator/health/liveness` | 匿名，仅状态 | 进程是否需要重启，不依赖外部服务 |
| `/api/actuator/health/readiness` | 匿名，仅状态 | 是否可接流量，包含 `readinessState`、`db`（含启用的 Oracle）、`cache` 和 `enrollment` |
| `/api/actuator/prometheus` | 匿名，只读抓取 | Prometheus 抓取；生产环境应放在内网或由反向代理限制来源 |
| `/api/actuator/metrics/**` | `*:*:*` 或 `monitor:metrics:query` | 单项指标诊断 |

浏览器代理拦截 Actuator 路径。Prometheus 通过受限内部网络抓取，不能把超级管理员浏览器 Token 写入抓取配置。

`enrollment` 从 PostgreSQL 主连接池借用连接并调用 `isValid(2)`，不重复校验首管或迁移历史。

`cache` 健康组件只访问当前选中的缓存，database 模式同时验证缓存表可读，缺表或连接失败会返回 DOWN。该模式排除 Redis 自动配置，不存在 Redis 健康连接；切换说明见 [缓存后端](cache.md)。

后台启动和容器健康检查以 readiness 为准。先核对 liveness，再检查数据库、缓存状态和 readiness。生产预检只校验配置和运行文件，不能证明依赖已就绪。上传目录与运行检查见[运行说明](runtime.md)。

## 请求关联

- 入口接受 `X-Request-ID`；只保留最长 64 位的安全字符，否则重新生成。
- 响应始终返回 `X-Request-ID`。
- JSON 日志自动包含 `requestId`、`requestMethod`、`requestPath`，认证后增加 `userId`。
- 框架内现有 `HttpUtils` 会向下游传播同一 `X-Request-ID`。新增 HTTP 客户端也必须设置该 Header。
- Request ID 是日志关联标识，不是认证凭据，也不能作为幂等键。

## 日志与脱敏

- **本地日志** Linux 的 `.runtime/service.log` 和 Windows 的 `.runtime/windows/service.log` 保存可读控制台输出。`.runtime/logs/java-backend.json.log` 保存可按 `requestId` 检索的 Logstash JSON。生产控制台和文件默认均用 JSON。
- **审计** 登录与授权仅写入[白名单字段](../api.md#8-操作日志)。禁止保存正文、Cookie、Authorization、密码散列和数据库异常原文。
- **慢 SQL** 主库 Druid 保留统计阈值，关闭可能包含绑定参数的原文输出。认证与缓存 Mapper 的日志级别为 `warn`。

`LOG_FILE` 控制文件位置。容器场景可以只采集标准输出，但要由部署配置确认日志保留、轮转和采集策略。

## 停机与容量

Oracle 扩展库使用独立 Druid 池及 Oracle SQL 检查，默认不创建；启用后的数据库健康检查会获取连接，因此 Oracle 故障会影响总体健康及 readiness。Oracle 的连接数和超时独立使用 `ORACLE_*` 变量，慢 SQL 阈值沿用 `DB_SLOW_SQL_MILLIS`；配置与事务限制见 [`多数据源接入`](datasources.md)。

- **优雅停机** Spring Boot 默认等待 30 秒，异步线程池也等待在途任务。
- **连接与线程池** Tomcat、Druid、异步和调度参数见 `.env.example`。按容器 CPU、内存、数据库连接上限与实测负载确定生产值。
