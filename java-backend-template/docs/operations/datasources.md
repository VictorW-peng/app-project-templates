# PostgreSQL 与 Oracle 数据源

基座认证、用户、角色、菜单、部门、字典与日志继续使用 PostgreSQL。Oracle 是可选扩展库，通过已有 `@DataSource` 机制接入；不会自动把 PostgreSQL Mapper 转换成 Oracle SQL。

## 配置与启用

`application-datasource.yml` 保存配置映射，`startup.json` 和 `.env.example` 提供变量契约。只有 `ORACLE_ENABLED=true` 才会创建 Oracle 连接池；关闭时无需 Oracle 地址或凭据。

| 环境变量 | 默认值 | 用途/要求 |
| --- | --- | --- |
| `ORACLE_ENABLED` | `false` | 是否启用 Oracle |
| `ORACLE_DATABASE_URL` | 空 | 启用时必填；JDBC Thin URL，不得内嵌账号密码 |
| `ORACLE_DATABASE_USERNAME` | 空 | 启用时必填；受控账号，由环境注入 |
| `ORACLE_DATABASE_PASSWORD` | 空 | 启用时必填；高敏感，密钥管理或环境注入 |
| `ORACLE_POOL_INITIAL_SIZE` | `0` | 初始连接数，0 表示按需创建 |
| `ORACLE_POOL_MIN_IDLE` | `0` | 最小空闲连接数 |
| `ORACLE_POOL_MAX_ACTIVE` | `8` | 最大连接数，必须大于 0 且不低于初始/最小连接数 |
| `ORACLE_POOL_MAX_WAIT_MS` | `10000` | 获取连接最大等待毫秒数，必须大于 0 |
| `ORACLE_CONNECT_TIMEOUT_MS` | `5000` | 建立连接超时毫秒数，必须大于 0 |
| `ORACLE_SOCKET_TIMEOUT_MS` | `30000` | 网络读取超时毫秒数，必须大于 0 |

服务名连接格式：`jdbc:oracle:thin:@//host:1521/service_name`；已有 SID 实例可使用 `jdbc:oracle:thin:@host:1521:SID`。服务名/SID、版本、字符集、时区及账号权限以 DBA 提供的信息为准。不要将示例直接当作真实地址。

驱动为 `com.oracle.database.jdbc:ojdbc11`，版本由当前 Spring Boot 4.0.3 BOM 管理（23.9.0.25.07），默认通过阿里云 Maven Central 镜像下载。驱动依赖通过本项目安装脚本准备，工具链和依赖源按项目约定维护。未获得实际 Oracle 版本前不声明已完成数据库兼容验证。

Oracle 独立使用 `SELECT 1 FROM DUAL` 校验连接、Oracle StatFilter/WallFilter，禁止多语句执行；不会继承 PostgreSQL 的 SQL 检查器。慢 SQL 阈值沿用 `DB_SLOW_SQL_MILLIS`。基座主库及原有 SLAVE 配置保持原有路径，SLAVE 不用于代替 Oracle。

开启但缺少连接信息或容量非法时，应用启动失败。网络与账号权限通过首次实际获取连接验证；健康探针同样会触发连接检查，不存在禁用 Oracle 后静默访问主库的回退行为。

## Service 使用方式

在 `app-business` 按领域为 Oracle 编写独立 Domain、Mapper 和 XML。下方代码演示数据源选择。

```java
@DataSource(DataSourceType.ORACLE)
@Transactional(readOnly = true)
public List<ExternalRecord> listRecords(ExternalRecordQuery query)
{
    return oracleRecordMapper.selectRecords(query);
}
```

方法上的注解优先于类上的注解。推荐将注解放在 Service 实现类或其 public 方法上，通过 Spring 注入的代理调用。类内部 `this.method()` 不会经过代理；需要切换时拆成另一个 Service。异步线程不继承调用者路由，异步目标也必须通过带注解的 Service 代理进入。

未标注的业务方法继承当前线程路由；顶层未标注调用使用 MASTER。`com.app.system.service` 中的基座 Service 调用默认选择 MASTER，避免 Oracle 业务误将用户/权限等基座查询发送给 Oracle。直接跨模块调用基座 Mapper 会绕过此保护，应调用基座 Service。

## 事务与嵌套调用

数据源切面在事务拦截器之前执行，同一方法同时标注 `@DataSource` 与 `@Transactional` 时先选择数据源再获取事务连接。嵌套调用结束或抛出异常后恢复外层路由，最外层结束后清理线程上下文。

一个活跃的本地事务中不能切换到另一个数据源，切面会在 SQL 执行前抛出异常。此限制也包括试图在活跃事务内以 `REQUIRES_NEW` 或 `NOT_SUPPORTED` 切换库：当前实现选择统一拒绝，避免在事务挂起前误选连接。

跨库业务使用无事务的编排层，分别调用 PostgreSQL 和 Oracle 的独立 Service 事务。两个事务不具备共同回滚能力；幂等、补偿、对账必须由具体业务设计。若 Oracle 事务需要基座信息，先在事务外通过基座 Service 获取必要信息。

## MyBatis 与分页

- 保留原生 MyBatis XML + PageHelper；`autoRuntimeDialect=true`、`autoDialectClass=old` 每次分页通过当前路由的 JDBC URL 选择 PostgreSQL/Oracle 方言，`closeConn=true` 关闭探测连接。配置依据 [PageHelper 官方说明](https://github.com/pagehelper/Mybatis-PageHelper/blob/master/wikis/en/HowToUse.md)。
- 方言探测会短暂额外借用一个连接；事务内分页的连接预算需为并发事务预留探测余量，避免所有连接都被事务占用后相互等待，不能将生产连接池直接缩减为 1。
- Oracle Mapper 使用独立 namespace/XML，编写 Oracle 兼容 SQL；不要把基座 PostgreSQL 的 `string_agg`、`ILIKE`、序列或类型转换直接复用到 Oracle。
- 不将同一 Mapper 的 MyBatis 二级缓存跨库共享，不依赖启动时固定的 `_databaseId` 进行运行时路由。SQL/参数/返回映射的数据库兼容性仍需真库测试。
- 主键生成策略由业务和 DBA 明确，Oracle 序列/标识列按具体版本设计；禁止通过自动建表或种子脚本测试。

## 验证、上线与回滚

1. 运行 `bash service.sh verify`，覆盖路由、嵌套清理、配置、事务及动态分页测试；这些测试使用模拟 JDBC，不连接外部数据库。
2. 在已授权的开发环境注入受控 Oracle 配置，使用 `bash service.sh restart local`；检查基座 PostgreSQL 登录/权限查询及 Oracle 独立业务查询、分页、失败回滚和健康指标。
3. 由 DBA 准备 Oracle 结构与种子，核查 SQL、授权与连接预算，再进行容量测试。PostgreSQL 主库按[启动说明](../startup.md)经 `prepare` 或 `db-migrate` 执行受控 Flyway 修订，外管模式另走 DBA 流程。
4. 回滚前停止调用 Oracle 的业务，再设置 `ORACLE_ENABLED=false` 并使用对应环境的项目重启脚本；仍调用 ORACLE 的代码会明确失败，不能依靠自动回退。

启用数据源的状态参与数据库 readiness；Oracle 故障会影响就绪结果。真实 Oracle 版本、服务名/SID、字符集、时区、账号授权、业务 SQL、补偿策略及连接池容量由接入方和 DBA 确认。模拟 JDBC 和静态扫描不代替真实连接、事务、分页与容量验收。
