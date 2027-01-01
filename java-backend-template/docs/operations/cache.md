# 共享缓存与 Key 命名空间

在各环境配置 `CACHE_TYPE`，使用项目脚本重启生效。

| 设置 | 运行依赖 | 多实例共享 |
| --- | --- | --- |
| `redis` | PostgreSQL + Redis | 共用 Redis 与相同命名空间 |
| `database` | PostgreSQL | 共用 PostgreSQL 主库、sys_cache_entry 表与相同命名空间 |

database 模式不会创建 Redis 客户端，不需要 Redis 地址或密码，也不会通过健康检查连接 Redis。程序仍包含 Redis 客户端依赖，以便同一份构建产物能够切换回 redis。

## 启用数据库模式

1. 按[首次启动](../startup.md)核准 PostgreSQL 专库，经 `prepare` 或 `db-migrate` 执行 Flyway 修订。`V1` 已包含 `sys_cache_entry`。仅外管库由 DBA 按[手工输入](../database/README.md)准备。核实应用账号拥有表或具备 SELECT、INSERT、UPDATE、DELETE 权限。
2. 在维护窗口停止全部后端实例，设置 `CACHE_TYPE=database`。
3. 设置新的 `CACHE_KEY_PREFIX`，同一应用所有实例保持一致。主库连接沿用 [首次启动](../startup.md) 的 DATABASE_* 字段。
4. 按环境使用 `./service.ps1` 或 `bash service.sh` 启动各实例，检查 readiness、登录、退出及跨实例撤销。

## 配置契约

| 环境变量 | 默认值与约束 |
| --- | --- |
| `CACHE_TYPE` | `local` 默认 `database`，`test` 和 `production` 默认 `redis`。仅允许这两个小写值。选 Redis 时必须提供 `REDIS_HOST`、`REDIS_PORT` 和 `REDIS_PASSWORD` |
| `CACHE_KEY_PREFIX` | 未设置则兼容 `REDIS_KEY_PREFIX`，再默认 `java-backend-template:<APP_ENV>:`；非空、首字母或数字、允许字母数字冒号下划线连字符，最长 128 字符，自动补末尾冒号 |
| `CACHE_DB_CLEANUP_INTERVAL_MS` | `60000` 毫秒，正数；仅 database 模式清理过期数据 |
| `CACHE_DB_CLEANUP_BATCH_SIZE` | `1000` 条，范围 1 至 10000；每实例每轮清理上限 |

TTL 由 PostgreSQL 时间判断，过期后立即不可读，物理删除允许延后；多个实例通过行锁与 SKIP LOCKED 协同清理。高写入场景需增加清理频率并观察 autovacuum 与表体积。

## 会话期限与撤销

每次签发使用随机登录 ID，键包含应用名和环境，值仅含成员 ID、验密版本、渠道及起止时间。签名绑定相同应用、环境、渠道和绝对到期时间。默认 4320 分钟，缓存按截止时刻计算剩余 TTL。每次受保护请求查主库的有效成员、版本、角色和权限，读取不续期、不回写。缓存缺失、到期或版本不符返回 401，存储异常返回 500。退出只删除所持登录，删除失败不会确认退出。停用使所有旧版本失效，旧缓存随 TTL 清理。

## 切换边界

所有实例必须停服后统一切换。没有运行时热切换、双写或自动故障回退。所选缓存不可用时 readiness 失败，不绕过限流或认证。

两种存储之间不迁移登录态、密码错误次数和防重状态。切换时用户需重新登录；不要让部分实例使用 Redis、部分使用数据库。每次切换或回滚都必须使用新的 CACHE_KEY_PREFIX，避免切回旧存储后尚未过期的旧会话重新有效。旧命名空间由运维在确认保留期后另行处理。

数据库模式是多个应用实例共享状态，支持分布式应用部署；它不会自动把单节点 PostgreSQL 变成分布式数据库。其可用性取决于现有数据库部署。

## 验证与容量

默认运行 `bash service.sh verify` 或 `./service.ps1 verify`。可选真库测试需先在获准的本机专用测试库准备好缓存表和应用账号权限，再显式注入以下变量。用户名和密码不得写入仓库。

```dotenv
# 本机独立测试库 JDBC URL，仅接受 localhost 或 127.0.0.1；未设置则跳过真库测试。
# CACHE_TEST_DATABASE_URL=jdbc:postgresql://127.0.0.1:5432/app_cache_test
# 测试数据库账号，受控凭据，仅测试时注入；需缓存表 DML 权限。
# CACHE_TEST_DATABASE_USERNAME=
# 测试数据库密码，高敏感，仅通过运行环境注入。
# CACHE_TEST_DATABASE_PASSWORD=
```

测试写入随机命名空间并清理，不会建库、建表或写种子。默认验证不需要连接真实 Redis/PostgreSQL。

数据库缓存用独立 MASTER 事务，防止 Oracle 路由或业务回滚影响安全状态；外层事务占用主库连接时会额外借用连接。生产需要按并发数配置连接池，并验证接口延迟、写入量、清理积压和 WAL。数据库模式用于减少组件依赖，不能据此承诺与 Redis 相同的高并发吞吐。

## Key 命名空间与业务调用

- 两种实现统一使用 `CACHE_KEY_PREFIX`。业务只传逻辑 key，不重复拼接前缀。
- Redis 实现由统一 RedisTemplate 处理顶层 key；Hash 内部字段不加前缀，值序列化、TTL 和 Lua 原子性保持原语义。查询得到的逻辑键再删除时不能重复加前缀。
- 通用业务使用 CacheService；需要 Redis 专有集合能力时使用项目现有 RedisCache。不得绕过命名空间使用原始连接或另建未配置的 StringRedisTemplate / Spring Cache。
- 命名空间只隔离逻辑 key，不提供 Redis ACL、内存、CPU 或连接数隔离；运维仍需配置受控账号和容量。前缀不得包含密码、Token 或隐私，日志不输出缓存值。
- 不同应用和环境使用不同前缀，切换及回退按上面的切换边界处理。

## 验收范围

- 离线检查覆盖非法前缀、单键与批量操作、中文键、Hash 字段、Lua KEYS、TTL 及命名空间隔离。
- 真库验证需覆盖共享状态、过期、安全计数、原子操作、连接超时、并发清理、独立 MASTER 事务与 Oracle 路由隔离。切换后验证重新登录，数据库模式还须确认无 Redis 连接。容量与高可用按目标部署单独验收。
