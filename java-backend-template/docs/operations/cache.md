# 共享缓存与 Key 命名空间

在后端运行环境选择一个值，使用项目脚本重启生效：

```dotenv
# 新应用 local 默认 database。test 和 production 保留 redis，存量环境不自动切换。
CACHE_TYPE=database
```

| 设置 | 运行依赖 | 多实例共享 |
| --- | --- | --- |
| `redis` | PostgreSQL + Redis | 共用 Redis 与相同命名空间 |
| `database` | PostgreSQL | 共用 PostgreSQL 主库、sys_cache_entry 表与相同命名空间 |

database 模式不会创建 Redis 客户端，不需要 Redis 地址或密码，也不会通过健康检查连接 Redis。程序仍包含 Redis 客户端依赖，以便同一份构建产物能够切换回 redis。

## 启用数据库模式

1. 新建环境先由 DBA 执行 [完整初始化](../database/postgresql-schema-and-seed.template.sql)，其中已包含缓存表，无需单独建表 SQL。表应由应用账号拥有，或由 DBA 授予 SELECT、INSERT、UPDATE、DELETE 权限。应用和工程脚本不会自动建表。
2. 在维护窗口停止全部后端实例，设置 `CACHE_TYPE=database`。
3. 设置新的 `CACHE_KEY_PREFIX`，同一应用所有实例保持一致。主库连接沿用 DATABASE_URL、DATABASE_USERNAME、DATABASE_PASSWORD。
4. 所有实例使用对应环境的 `bash service.sh start local` 或生产启动流程启动，检查 readiness、登录、退出、字典和参数缓存刷新。

源码中的 `.env.local` / `.env.production` 保持默认 Redis；只有修改开关并重启才切换。

## 配置契约

| 环境变量 | 默认值与约束 |
| --- | --- |
| `CACHE_TYPE` | `redis`；仅允许小写 `redis`、`database`，非法值启动失败 |
| `CACHE_KEY_PREFIX` | 未设置则兼容 `REDIS_KEY_PREFIX`，再默认 `java-backend-template:<APP_ENV>:`；非空、首字母或数字、允许字母数字冒号下划线连字符，最长 128 字符，自动补末尾冒号 |
| `CACHE_DB_CLEANUP_INTERVAL_MS` | `60000` 毫秒，正数；仅 database 模式清理过期数据 |
| `CACHE_DB_CLEANUP_BATCH_SIZE` | `1000` 条，范围 1 至 10000；每实例每轮清理上限 |

TTL 由 PostgreSQL 时间判断，过期后立即不可读，物理删除允许延后；多个实例通过行锁与 SKIP LOCKED 协同清理。高写入场景需增加清理频率并观察 autovacuum 与表体积。

## 会话期限与撤销

每次签发使用随机登录 ID，键包含应用名和环境，值仅含成员 ID、验密版本、渠道及起止时间。签名绑定相同应用、环境、渠道和绝对到期时间。默认 4320 分钟，缓存按截止时刻计算剩余 TTL。每次受保护请求查主库的有效成员、版本、角色和权限，读取不续期、不回写。缓存缺失、到期或版本不符返回 401，存储异常返回 500。退出只删除所持登录，删除失败不会确认退出。停用使所有旧版本失效，旧缓存随 TTL 清理。

## 切换边界

这是一项部署配置，不是后台页面中的热切换按钮，也不进行 Redis 故障后的自动双写/回退。已选缓存不可用时失败并反映到 readiness，不绕过限流或认证。

两种存储之间不迁移登录态、密码错误次数和防重状态。切换时用户需重新登录；不要让部分实例使用 Redis、部分使用数据库。每次切换或回滚都必须使用新的 CACHE_KEY_PREFIX，避免切回旧存储后尚未过期的旧会话重新有效。旧命名空间由运维在确认保留期后另行处理。

数据库模式是多个应用实例共享状态，支持分布式应用部署；它不会自动把单节点 PostgreSQL 变成分布式数据库。其可用性取决于现有数据库部署。

## 验证与容量

执行 `bash service.sh verify`。可选真库测试要求 DBA 事先在专用本机空测试库执行完整初始化，准备包含缓存表的测试环境，再显式注入以下变量；用户名和密码不得写入仓库：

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

- 两种实现统一使用 CACHE_KEY_PREFIX；未设置时兼容 REDIS_KEY_PREFIX，再按应用和环境给出默认前缀。业务传逻辑 key，不手工重复拼接前缀。
- Redis 实现由统一 RedisTemplate 处理顶层 key；Hash 内部字段不加前缀，值序列化、TTL 和 Lua 原子性保持原语义。查询得到的逻辑键再删除时不能重复加前缀。
- 通用业务使用 CacheService；需要 Redis 专有集合能力时使用项目现有 RedisCache。不得绕过命名空间使用原始连接或另建未配置的 StringRedisTemplate / Spring Cache。
- 命名空间只隔离逻辑 key，不提供 Redis ACL、内存、CPU 或连接数隔离；运维仍需配置受控账号和容量。前缀不得包含密码、Token 或隐私，日志不输出缓存值。
- 不同应用/环境使用不同前缀，同一应用所有实例保持一致。更换前缀会使现有登录态及安全计数不可见；需重新登录并评估回滚时旧状态重新有效的风险，不自动清理旧 key。

开发检查覆盖非法前缀、单键与批量操作、中文键、Hash 字段、Lua KEYS、TTL 及命名空间隔离；使用本项目 `bash service.sh verify`，真实缓存和容量测试在受控环境另行验收。

## 验收边界

该能力没有新增 HTTP API、权限码或 OpenAPI，不提供自动故障切换、双写、状态迁移、运行时热切换或进程内缓存。运维负责统一配置和实例重启，DBA 负责预备缓存表及 DML 权限，应用不执行 DDL。

database 模式应验证：不创建 Redis 客户端、不读取 Redis 必填配置、不连接 Redis；状态跨实例共享；过期、令牌、安全计数及原子操作正确。还需覆盖超时、并发、独立 MASTER 事务与 Oracle 路由隔离、异常后清理、连接/WAL/清理积压和缓存状态切换后的重新登录。

单元与模拟 JDBC 检查不等于真实 PostgreSQL/Redis、多实例或容量验收。PostgreSQL 高可用由基础设施提供，共享缓存表不会把单点数据库变成分布式数据库；吞吐与延迟要在目标资源预算内实测。切换和回滚均需评估旧安全状态重新有效的风险。
