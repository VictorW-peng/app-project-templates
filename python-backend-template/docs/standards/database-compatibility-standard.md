# PostgreSQL 与 Oracle 数据库兼容标准

本标准规定后端同时支持 PostgreSQL 和 Oracle 时的共同边界。PostgreSQL 的命名、
审计、事务、索引和运维要求继续遵循
[`PostgreSQL 数据库使用规范 v1.1`](../../../standards/database/postgresql-database-standard-v1.1.md)。

## 1. 支持范围

| 数据库 | SQLAlchemy URL 驱动 | 最低数据库版本 | 运行方式 |
| --- | --- | --- | --- |
| PostgreSQL | `postgresql+psycopg` | 由 PostgreSQL 规范确定 | psycopg 3 |
| Oracle | `oracle+oracledb` | 12.1 | python-oracledb Thin |

Oracle 默认使用 Thin 模式，不安装 Oracle Client。若目标数据库或认证方式只能通过
Thick 模式访问，应由项目单独设计客户端库安装和初始化流程，不能在通用脚手架中
静默切换。

## 2. 配置契约

- PostgreSQL 连接分开提供 DATABASE_TYPE、DATABASE_HOST、DATABASE_PORT、DATABASE_NAME、DATABASE_USERNAME、DATABASE_PASSWORD 和 DATABASE_SSL_MODE。口令按原值传入，无需 URL 编码。TLS 可选 disable、prefer、require、verify-ca、verify-full。两种验证模式还需提供容器或原生进程可读的 DATABASE_SSL_ROOT_CERT。
- `DATABASE_SCHEMA` 是 ORM 中逻辑 schema `app` 对应的实际 schema。
- PostgreSQL 基线固定使用 `app` schema，因此 `DATABASE_SCHEMA=app`。
- Oracle 不创建用户或 tablespace；部署前由 DBA 创建用户并授权。通常把
  `DATABASE_SCHEMA` 设置为 Oracle 用户名。
- URL、密码、钱包、证书和客户端库路径只由目标环境注入，不提交到仓库。

Oracle Thin 配置示例

```dotenv
DATABASE_TYPE=oracle
DATABASE_HOST=oracle-host
DATABASE_PORT=1521
DATABASE_SERVICE_NAME=APP_PDB
DATABASE_SCHEMA=appuser
```

## 3. SQL 与模型规则

- Repository 使用 SQLAlchemy 表达式，不拼接方言专用 SQL。
- 健康检查使用 `select(1)`，由方言负责 Oracle 的 `FROM DUAL`。
- 时间列使用带时区的 SQLAlchemy 时间类型；应用层统一传递有时区时间。
- 主键由数据库生成：PostgreSQL 使用现有自增行为，Oracle 使用 Identity。
- 逻辑删除后的业务唯一性使用计算列 `active_component` 加唯一索引实现。禁止在
  共享模型中新增 PostgreSQL 部分索引或 Oracle 函数索引作为唯一实现。
- 已知唯一冲突分别识别 PostgreSQL SQLSTATE `23505` 和 Oracle `ORA-00001`，
  对外映射为同一应用错误。
- 新增 SQL 或类型必须同时通过 PostgreSQL 与 Oracle 方言编译检查；确需专用的
  数据库结构 SQL 时由外部 DBA/SQL 交付流程分别维护，不进入共享 Repository。

## 4. 数据库结构管理

Oracle 数据库结构由外部 DBA/SQL 交付流程负责。新版 PostgreSQL 可由受控入口核对目标和历史，持锁运行已审核的 Alembic 修订。业务请求、安装、构建、打包及默认测试不得修改结构。

建库、建用户由环境提供方完成。PostgreSQL 版本化修订与 Oracle 结构变更分别提供经过评审的
SQL 交付物，并在应用发布前完成备份、权限确认、测试环境验证和生产变更审批。后端
只连接已经准备完成且与当前 ORM 模型兼容的数据库。

## 5. 验证要求

数据库相关改动至少完成：

1. Ruff、单元测试和应用集成测试。
2. 核对产物中的 PostgreSQL 修订、清单及工具版本。确认仅受控入口可执行迁移，Oracle 不进入该路径。
3. PostgreSQL 与 Oracle SQLAlchemy 方言编译验证。
4. 在由外部流程准备的目标数据库上完成 CRUD、乐观锁、逻辑删除后重建同名组件和 readiness 验证。

没有 Oracle 实例时，可以完成前三项中的静态与编译验证，但不得宣称已完成真实
Oracle 联调。

## 6. 参考

- [SQLAlchemy Oracle 方言](https://docs.sqlalchemy.org/en/20/dialects/oracle.html)
- [python-oracledb 初始化与 Thin/Thick 模式](https://python-oracledb.readthedocs.io/en/stable/user_guide/initialization.html)
