# 后端健康检查与可观测性

所有路径都位于应用 `/api` 上下文中。

| Endpoint | 访问策略 | 用途 |
| --- | --- | --- |
| `/api/actuator/health` | 匿名，仅状态 | 应用总体健康 |
| `/api/actuator/health/liveness` | 匿名，仅状态 | 进程是否需要重启，不依赖外部服务 |
| `/api/actuator/health/readiness` | 匿名，仅状态 | 是否可接流量；包含 PostgreSQL、当前 CACHE_TYPE 选中的缓存及启用后的 Oracle 数据源 |
| `/api/actuator/prometheus` | 匿名，只读抓取 | Prometheus 抓取；生产环境应放在内网或由反向代理限制来源 |
| `/api/actuator/metrics/**` | `*:*:*` 或 `monitor:metrics:query` | 单项指标诊断 |

生产代理不得把除上述端点外的 Actuator 能力对公网开放。Prometheus 使用受限服务账号或内部网络访问，不能把超级管理员浏览器 Token 写入抓取配置。

`cache` 健康组件只访问当前选中的缓存，database 模式同时验证缓存表可读，缺表或连接失败会返回 DOWN。该模式排除 Redis 自动配置，不存在 Redis 健康连接；切换说明见 [缓存后端](cache.md)。

后台启动和容器健康检查以 readiness 为准。先核对 liveness，再检查数据库、缓存状态和 readiness。生产预检只校验配置和运行文件，不能证明依赖已就绪。上传目录与运行检查见[运行说明](runtime.md)。

## 请求关联

- 入口接受 `X-Request-ID`；只保留最长 64 位的安全字符，否则重新生成。
- 响应始终返回 `X-Request-ID`。
- JSON 日志自动包含 `requestId`、`requestMethod`、`requestPath`，认证后增加 `userId`。
- 框架内现有 `HttpUtils` 会向下游传播同一 `X-Request-ID`。新增 HTTP 客户端也必须设置该 Header。
- Request ID 是日志关联标识，不是认证凭据，也不能作为幂等键。

## 日志与脱敏

本地开发默认同时保留两类日志：Linux `.runtime/service.log` 或 Windows `.runtime/windows/service.log` 记录控制台普通可读日志，便于直接排障；`.runtime/logs/java-backend.json.log` 记录 Logstash JSON 结构化日志，便于按 `requestId` 检索。生产默认控制台和文件都使用 Logstash JSON 结构化日志，便于统一采集。本地登录与授权只向审计表写入[白名单字段](../api.md#8-操作日志)。主库 Druid 的慢 SQL 原文可能包含绑定参数，已关闭原文输出，保留统计阈值。认证与缓存 Mapper 的日志级别为 warn。禁止记录请求正文、Cookie、Authorization、密码散列或数据库异常原文。

`LOG_FILE` 控制文件位置。容器场景可以只采集标准输出，但要由部署配置确认日志保留、轮转和采集策略。

## 停机与容量

Oracle 扩展库使用独立 Druid 池及 Oracle SQL 检查，默认不创建；启用后的数据库健康检查会获取连接，因此 Oracle 故障会影响总体健康及 readiness。Oracle 的连接数和超时独立使用 `ORACLE_*` 变量，慢 SQL 阈值沿用 `DB_SLOW_SQL_MILLIS`；配置与事务限制见 [`多数据源接入`](datasources.md)。

Spring Boot 使用优雅停机，默认等待 30 秒；异步线程池也等待在途任务。Tomcat、Druid、异步和调度线程池参数均可通过 `.env.example` 中列出的环境变量调整。默认值只是开发基线，生产值必须结合容器 CPU/内存、数据库连接上限和压测结果确定。
