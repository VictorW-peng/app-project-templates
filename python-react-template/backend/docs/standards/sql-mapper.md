# SQL Mapper 约定

后端支持将稳定 SQL 从 Repository 的 Python 代码中独立到 `backend/src/app/sql/`。该能力用于
复杂查询、报表查询和 DBA 维护频率较高的语句；简单的 ORM 查询仍可直接使用 SQLAlchemy。

## 文件格式

每个 `.sql` 文件只保存一条语句，并以语句名开头：

```sql
-- name: system.user.get
SELECT id, username, status
FROM ${schema}.t_user
WHERE id = :user_id
```

需要数据库方言差异时，可以增加同名方言文件：

```sql
-- name: system.user.get
-- dialect: oracle
SELECT id, username, status
FROM ${schema}.t_user
WHERE id = :user_id
```

Mapper 会优先选择指定方言版本，没有方言版本时回退到默认版本。SQL 文件通过
`SqlCatalog.from_directory()` 加载，Repository 通过 `SqlMapper.fetch_all()`、`fetch_one()`、
`fetch_scalar()` 或 `execute()` 调用。

## 安全与事务边界

- `:user_id` 这类值必须使用 SQLAlchemy 参数绑定，禁止字符串拼接。
- `${schema}` 只能用于应用启动时注入的受信任标识符，不能接受请求参数；表名、列名、排序字段
  等动态标识符必须使用白名单。
- Mapper 不提交、不回滚、不创建 Session。Repository/Service 负责事务边界和异常转换。
- 分页上限、排序白名单、逻辑删除条件和数据权限条件仍属于 Repository/Service 的业务契约，
  不能因为 SQL 外置而消失。
- 不建议照搬 MyBatis XML 的任意动态标签。可选条件少时使用参数化条件；组合复杂时使用明确的
  SQL 变体，或在 Python 中使用 SQLAlchemy 的表达式构造器。

## 推荐目录

```text
backend/src/app/sql/
  system/
    user_list.sql
    user_list.oracle.sql
  audit/
    operation_log_list.sql
```

这个方案保留 SQLAlchemy 的数据库连接池、事务、PostgreSQL/Oracle 方言能力，同时让 SQL 可以由
后端开发和 DBA 单独审查。不要把模型映射、权限逻辑、事务和错误处理全部塞回 SQL 文件。
