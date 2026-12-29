# PostgreSQL 数据库使用规范


> **版本**：v1.1
> **适用范围**：公司各业务项目组
> **数据库版本**：PostgreSQL 14+（推荐 15 或 16）
> **文档目标**：统一数据库设计、开发、运维标准，降低维护成本，提升系统稳定性与可扩展性

---

**目录**

1. 总则
2. 命名规范
3. 数据库与 Schema 规范
4. 表设计规范（含历史表规范）
5. 字段设计规范
6. 索引规范
7. SQL 编写规范
8. 事务与并发规范
9. 分区与分表规范
10. 权限与安全规范
11. 备份与恢复规范
12. 运维与变更规范
13. 附录：常用类型、示例与创建数据库模板

---

## 1. 总则

### 1.1 设计原则

数据库设计应遵循以下核心原则：

- **规范性**：统一命名、统一风格、统一约束，便于团队协作与长期维护。
- **简洁性**：避免过度设计，字段与表结构应清晰表达业务含义。
- **扩展性**：预留合理的扩展空间，避免后期大规模重构。
- **安全性**：数据访问最小权限原则，敏感数据必须加密或脱敏。
- **性能优先**：合理使用索引、避免全表扫描、控制单表数据量。
- **数据完整性**：通过约束（主键、外键、非空、唯一等）保证数据一致性。

### 1.2 适用范围

本规范适用于公司内所有使用 PostgreSQL 作为存储引擎的业务系统，包括但不限于：管理后台系统、内部工具系统。对于 OLAP、数据仓库、时序数据等特殊场景，可在本规范基础上制定补充细则。

### 1.3 违反规范处理

所有 DDL 变更需提交 DBA 评审。未通过评审的变更不得上线生产环境。对于历史遗留不符合规范的库表，应制定迁移计划逐步整改。

---

## 2. 命名规范

### 2.1 通用命名原则

所有数据库对象（库、Schema、表、字段、索引、视图、函数等）的命名必须遵守以下规则：

- 仅使用小写英文字母、数字和下划线 `_`，禁止使用大写字母、空格、连字符或中文。
- 以英文字母开头，不得以数字或下划线开头。
- 长度不超过 **63 个字符**（PostgreSQL 标识符上限），推荐 **30 个字符以内**。
- 使用有意义的英文单词或公认缩写，禁止使用拼音或拼音缩写。
- 禁止使用 PostgreSQL 保留字（如 `user`、`order`、`group`、`table` 等），如必须使用请添加业务前缀。
- 采用 `snake_case` 风格，单词之间用下划线分隔。

### 2.2 数据库命名

数据库名称格式：`{业务线}_{系统}_{环境}`

| 环境 | 后缀 | 示例 |
|------|------|------|
| 开发 | `_dev` | `pay_trade_dev` |
| 测试 | `_test` | `pay_trade_test` |
| 预发 | `_stg` | `pay_trade_stg` |
| 生产 | `_prod` 或省略 | `pay_trade_prod` |

### 2.3 Schema 命名

Schema 用于逻辑隔离业务模块，命名采用业务域或模块名，例如：`user`、`order`、`payment`、`audit`。默认 `public` schema 不得用于生产业务表，应由项目显式创建业务 schema。

### 2.4 表命名

表名格式：`{模块前缀}_{业务实体}[_{子类型}]`

- 使用名词或名词短语，**单数形式**（如 `t_user` 而非 `t_users`）。
- 业务主表推荐前缀 `t_`，关联关系表使用 `r_`，字典表使用 `d_`，日志表使用 `log_`，临时表使用 `tmp_`。
- 分区子表统一加日期或序号后缀，如 `log_order_202501`。

| 类型 | 前缀 | 示例 |
|------|------|------|
| 业务主表 | `t_` | `t_user`、`t_order` |
| 关系关联表 | `r_` | `r_user_role` |
| 字典/配置表 | `d_` | `d_city`、`d_config` |
| 日志/流水表 | `log_` | `log_login`、`log_operation` |
| 统计/汇总表 | `stat_` | `stat_daily_order` |
| 临时表 | `tmp_` | `tmp_migrate_user` |

### 2.5 字段命名

- 使用有明确业务含义的名称，禁止使用 `a`、`b`、`col1` 等无意义名称。
- 布尔字段推荐使用 `is_`、`has_`、`can_` 前缀，如 `is_deleted`、`has_paid`。
- 时间字段使用 `_at` 或 `_time` 后缀，如 `created_at`、`expire_time`。
- 外键字段使用 `{关联表实体}_id` 形式，如 `user_id`、`order_id`。
- 金额字段使用 `_amount` 后缀，并注明币种，如 `pay_amount`、`refund_amount_cny`。
- 避免与 SQL 关键字同名。

### 2.6 索引命名

索引命名格式：`{类型}_{表名}_{字段名}`

| 类型 | 前缀 | 示例 |
|------|------|------|
| 主键 | `pk_` | `pk_t_user` |
| 唯一索引 | `uk_` | `uk_t_user_email` |
| 普通索引 | `idx_` | `idx_t_order_user_id` |
| 组合索引 | `idx_` | `idx_t_order_user_id_status` |
| 外键 | `fk_` | `fk_t_order_user_id` |
| 全文索引 | `ft_` | `ft_t_article_content` |
| GIN/GiST | `gin_` / `gist_` | `gin_t_article_tags` |

### 2.7 其他对象命名

| 对象类型 | 前缀 | 示例 |
|---------|------|------|
| 视图 | `v_` | `v_user_order_summary` |
| 物化视图 | `mv_` | `mv_daily_sales` |
| 序列 | `seq_` | `seq_t_order_id` |
| 函数 | `fn_` | `fn_calc_age` |
| 存储过程 | `sp_` | `sp_archive_order` |
| 触发器 | `tg_` | `tg_t_user_updated_at` |
| 类型 | `ty_` | `ty_order_status` |

---

## 3. 数据库与 Schema 规范

### 3.1 数据库实例规范

单个 PostgreSQL 实例建议承载的业务数据库数量不超过 **10 个**，单实例数据总量建议不超过 **2TB**。核心业务必须与非核心业务在实例层面隔离。不同业务线、不同重要等级的业务不得共享同一个数据库。

### 3.2 字符集与排序规则

所有数据库统一使用以下配置：

- **字符集**：`UTF8`
- **排序规则**：`en_US.UTF-8`（通用）或 `C`（性能敏感场景）
- **时区**：统一使用 **北京时间 `Asia/Shanghai`**（等价于 `PRC` / `CST` / `UTC+8`）。数据库层面所有时间字段使用 `TIMESTAMPTZ`，PostgreSQL 会自动存储为 UTC，但 **会话与客户端统一以 `Asia/Shanghai` 展示**，业务无需在应用层做时区转换。

会话时区配置（实例级别推荐在 `postgresql.conf` 设置）：

```ini
# postgresql.conf
timezone = 'Asia/Shanghai'
log_timezone = 'Asia/Shanghai'
```

也可以在数据库或角色级别指定，避免依赖实例全局配置：

```sql
ALTER DATABASE pay_trade_prod SET timezone TO 'Asia/Shanghai';
ALTER ROLE  app_pay_trade     SET timezone TO 'Asia/Shanghai';
```

创建数据库示例（完整版本见附录 13.6）：

```sql
CREATE DATABASE pay_trade_prod
    WITH OWNER = app_pay_trade
    ENCODING = 'UTF8'
    LC_COLLATE = 'en_US.UTF-8'
    LC_CTYPE = 'en_US.UTF-8'
    TEMPLATE = template0
    CONNECTION LIMIT = 500;

ALTER DATABASE pay_trade_prod SET timezone TO 'Asia/Shanghai';
```

---

## 4. 表设计规范

### 4.1 存储引擎与表类型

PostgreSQL 默认使用堆表（Heap Table），一般业务无需特殊指定。对于超大数据量（亿级以上）、时序数据、归档数据，应评估使用 **分区表**、**BRIN 索引** 或引入 **TimescaleDB** 等扩展。

### 4.2 表结构设计原则

- 每张表必须有**主键**，名字必须使用 `id`，必须使用 `BIGINT` + 自增序列。
- 每张表必须包含以下**标准审计字段**：

```sql
created_at    TIMESTAMPTZ   NOT NULL DEFAULT CURRENT_TIMESTAMP,
updated_at    TIMESTAMPTZ   NOT NULL DEFAULT CURRENT_TIMESTAMP,
created_by    VARCHAR(64),
updated_by    VARCHAR(64),
is_deleted    SMALLINT      NOT NULL DEFAULT 0
```

- **乐观锁字段（按需）**：如果业务涉及并发更新（例如库存扣减、余额变更、订单状态流转、审批流等），**必须**增加 `version` 字段，作为乐观锁版本号。

```sql
version       BIGINT        NOT NULL DEFAULT 0
```

更新时必须带上版本号比对，并使版本号自增：

```sql
UPDATE t_account
SET balance    = balance - 100,
    version    = version + 1,
    updated_at = CURRENT_TIMESTAMP
WHERE id = :id
  AND version = :old_version;
-- 返回影响行数为 0 表示版本已变，需要业务侧重试或报错
```

使用乐观锁时的要求：
- `version` 字段不得由客户端随意传入构造，必须是先 `SELECT` 出当前版本再比对更新。
- 不得同时使用悲观锁（`SELECT ... FOR UPDATE`）与乐观锁，选其一即可。
- 乐观锁仅适用于冲突率较低的场景；高冲突场景请使用悲观锁或队列串行化。

- 每张表必须添加中文 `COMMENT` 说明业务用途，每个字段也应添加 `COMMENT`。
- 单表字段数量建议不超过 **50 个**，超过应考虑垂直拆分。
- 单表数据量预估超过 **500 万行** 或 **10GB** 时，必须设计分区或分表方案（详见第 9 章）。对于超大的写入型历史数据，推荐采用 **历史表归档方案**（详见 4.4 节）。
- 避免使用外键约束（`FOREIGN KEY`）。外键会在高并发场景下产生锁竞争，约束由应用层保证；但应在外键字段上建立索引。
- 禁止使用大字段（`TEXT`、`BYTEA`）做频繁更新或作为索引字段。

### 4.3 标准建表模板

```sql
CREATE TABLE user.t_user (
    id            BIGSERIAL      PRIMARY KEY,
    user_no       VARCHAR(32)    NOT NULL,
    username      VARCHAR(64)    NOT NULL,
    email         VARCHAR(128),
    phone         VARCHAR(20),
    status        SMALLINT       NOT NULL DEFAULT 1,
    is_deleted    SMALLINT       NOT NULL DEFAULT 0,
    created_at    TIMESTAMPTZ    NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at    TIMESTAMPTZ    NOT NULL DEFAULT CURRENT_TIMESTAMP,
    created_by    VARCHAR(64),
    updated_by    VARCHAR(64),
    CONSTRAINT uk_t_user_user_no UNIQUE (user_no)
);

COMMENT ON TABLE  user.t_user IS '用户主表';
COMMENT ON COLUMN user.t_user.id         IS '主键ID';
COMMENT ON COLUMN user.t_user.user_no    IS '用户编号，业务唯一';
COMMENT ON COLUMN user.t_user.username   IS '用户名';
COMMENT ON COLUMN user.t_user.email      IS '邮箱';
COMMENT ON COLUMN user.t_user.phone      IS '手机号，需加密存储';
COMMENT ON COLUMN user.t_user.status     IS '状态：1-正常, 2-禁用, 3-注销';
COMMENT ON COLUMN user.t_user.is_deleted IS '逻辑删除：0-未删除, 1-已删除';
COMMENT ON COLUMN user.t_user.created_at IS '创建时间';
COMMENT ON COLUMN user.t_user.updated_at IS '更新时间';
```

### 4.4 历史表（归档表）规范

**4.4.1 什么情况下需要建历史表**

当业务主表满足以下任一情况时，**必须**评估设计历史表方案：

- 主表仅保留"当前/近期"数据，历史数据需要查询但不参与日常业务（例如订单超过 1 年后归档、登录日志超过 90 天归档）。
- 需要完整追溯某条记录的变更轨迹（例如订单状态流转、合同版本、配置变更、审批流、敏感字段修改记录）。
- 主表数据量已达分区阈值（500 万行或 10GB），但按时间分区+归档的方式比单纯分区更符合业务查询模式。
- 合规/审计要求留存原始数据（例如金融交易记录、用户操作日志）保留若干年。

**4.4.2 历史表分类**

根据业务语义不同，历史表分为两类，命名与字段要求不同：

| 类型 | 语义 | 命名前缀 | 典型场景 |
|------|------|----------|----------|
| **归档表** | 主表数据按时间"搬家"到归档表，主表只保留热数据 | `his_` | 订单归档、日志归档、过期会话归档 |
| **变更历史表** | 每次对主表的增、改、删都写一条历史快照，主表仍保留最新数据 | `his_` + `_log` 后缀 | 订单状态变更、配置变更、敏感字段修改留痕 |

命名规则：
- 归档表：`his_{原主表名去掉 t_ 前缀}`，例如主表 `t_order` → 归档表 `his_order`。
- 变更历史表：`his_{原主表名去掉 t_ 前缀}_log`，例如主表 `t_order` → 变更历史表 `his_order_log`。

**4.4.3 历史表必须包含的字段**

除了**完整复制主表的所有业务字段**外，历史表还必须包含以下**归档元数据字段**：

| 字段名 | 类型 | 必需 | 说明 |
|--------|------|------|------|
| `id` | `BIGSERIAL` | ✅ | 历史表**独立的自增主键**，不得复用主表 id |
| `source_id` | `BIGINT` | ✅ | 来源主表的业务主键 id，必须加索引 |
| `source_table` | `VARCHAR(64)` | 推荐 | 来源表名，便于多源归档共用一张历史表时区分 |
| `operation_type` | `SMALLINT` | 变更历史表必需 | 操作类型：1-INSERT, 2-UPDATE, 3-DELETE |
| `operation_time` | `TIMESTAMPTZ` | ✅ | 归档/变更发生时间，默认 `CURRENT_TIMESTAMP` |
| `operator` | `VARCHAR(64)` | ✅ | 操作人（变更触发者），系统操作可填 `SYSTEM` |
| `operator_ip` | `VARCHAR(45)` | 推荐 | 操作人 IP，合规审计需要 |
| `biz_reason` | `VARCHAR(200)` | 推荐 | 归档/变更原因，便于追溯 |
| `archived_batch_no` | `VARCHAR(64)` | 归档表推荐 | 批次号，同一次归档任务共用 |
| 原主表全部字段 | - | ✅ | 原样复制，**字段名、类型、顺序保持一致** |
| `created_at` / `updated_at` | `TIMESTAMPTZ` | ✅ | 保留主表的原始时间，不得被归档动作覆盖 |

**重要原则**：
- 历史表**禁止**定义唯一约束到业务字段（如 `order_no`），因为同一 `order_no` 可能会有多条变更记录。
- 历史表**禁止**使用乐观锁 `version` 字段约束，历史表仅写入、不更新。
- 历史表默认**仅支持 INSERT 和 SELECT**，不允许 UPDATE / DELETE（清理除外，见 4.4.6）。

**4.4.4 归档表建表模板**

以订单归档为例：

```sql
CREATE TABLE archive.his_order (
    -- 归档元数据
    id                 BIGSERIAL      PRIMARY KEY,
    source_id          BIGINT         NOT NULL,
    source_table       VARCHAR(64)    NOT NULL DEFAULT 't_order',
    operation_time     TIMESTAMPTZ    NOT NULL DEFAULT CURRENT_TIMESTAMP,
    operator           VARCHAR(64)    NOT NULL DEFAULT 'SYSTEM',
    biz_reason         VARCHAR(200),
    archived_batch_no  VARCHAR(64),

    -- 以下为主表 t_order 的业务字段（保持一致）
    order_no           VARCHAR(32)    NOT NULL,
    user_id            BIGINT         NOT NULL,
    product_id         BIGINT         NOT NULL,
    quantity           INTEGER        NOT NULL,
    unit_price         NUMERIC(20,4)  NOT NULL,
    pay_amount         NUMERIC(20,4)  NOT NULL,
    currency           VARCHAR(8)     NOT NULL,
    status             SMALLINT       NOT NULL,
    remark             VARCHAR(500),
    extra_info         JSONB,
    is_deleted         SMALLINT       NOT NULL DEFAULT 0,
    created_at         TIMESTAMPTZ    NOT NULL,
    updated_at         TIMESTAMPTZ    NOT NULL,
    created_by         VARCHAR(64),
    updated_by         VARCHAR(64)
);

-- 索引
CREATE INDEX idx_his_order_source_id        ON archive.his_order (source_id);
CREATE INDEX idx_his_order_order_no         ON archive.his_order (order_no);
CREATE INDEX idx_his_order_user_id          ON archive.his_order (user_id, operation_time DESC);
CREATE INDEX idx_his_order_operation_time   ON archive.his_order (operation_time DESC);
CREATE INDEX idx_his_order_archived_batch   ON archive.his_order (archived_batch_no);

COMMENT ON TABLE  archive.his_order IS '订单归档表，存储 t_order 归档后的历史订单';
COMMENT ON COLUMN archive.his_order.source_id         IS '来源 t_order.id';
COMMENT ON COLUMN archive.his_order.operation_time    IS '归档时间';
COMMENT ON COLUMN archive.his_order.operator          IS '归档操作人，系统任务填 SYSTEM';
COMMENT ON COLUMN archive.his_order.archived_batch_no IS '归档批次号，同一次任务共用';
```

**4.4.5 变更历史表建表模板**

以订单状态变更留痕为例：

```sql
CREATE TABLE archive.his_order_log (
    -- 历史元数据
    id                 BIGSERIAL      PRIMARY KEY,
    source_id          BIGINT         NOT NULL,
    source_table       VARCHAR(64)    NOT NULL DEFAULT 't_order',
    operation_type     SMALLINT       NOT NULL,
    operation_time     TIMESTAMPTZ    NOT NULL DEFAULT CURRENT_TIMESTAMP,
    operator           VARCHAR(64)    NOT NULL,
    operator_ip        VARCHAR(45),
    biz_reason         VARCHAR(200),

    -- 变更前后快照（二选一或都有，视业务而定）
    before_data        JSONB,
    after_data         JSONB,

    -- 关键业务字段冗余（便于直接查询，不用解 JSON）
    order_no           VARCHAR(32)    NOT NULL,
    status_before      SMALLINT,
    status_after       SMALLINT,

    created_at         TIMESTAMPTZ    NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX idx_his_order_log_source_id   ON archive.his_order_log (source_id, operation_time DESC);
CREATE INDEX idx_his_order_log_order_no    ON archive.his_order_log (order_no, operation_time DESC);
CREATE INDEX idx_his_order_log_oper_time   ON archive.his_order_log (operation_time DESC);

COMMENT ON TABLE  archive.his_order_log IS '订单变更历史表，记录 t_order 每次变更快照';
COMMENT ON COLUMN archive.his_order_log.operation_type IS '操作类型：1-新增, 2-修改, 3-删除';
COMMENT ON COLUMN archive.his_order_log.before_data    IS '变更前完整快照，JSON';
COMMENT ON COLUMN archive.his_order_log.after_data     IS '变更后完整快照，JSON';
```

**4.4.6 历史表写入与清理**

**写入方式**（按优先级推荐）：

1. **应用层双写**（推荐）：业务代码在主表变更同一事务内写入历史表。清晰可控，便于添加业务语义。
2. **数据库触发器**：对透明度要求高、且历史表结构稳定的场景适用。注意触发器会增加主表写入延迟。
3. **CDC / 定时任务批量归档**：适合大批量归档（如每日凌晨将 1 年前的订单搬到 `his_order`），使用 `INSERT ... SELECT` + `DELETE`，**必须分批**（建议每批 1000 ~ 10000 行）并在事务中执行。

**清理策略**：

- 变更历史表：按业务合规要求保留（一般 1~3 年），超期数据通过按月分区 + `DROP PARTITION` 删除，禁止大范围 `DELETE`。
- 归档表：原则上**永久保留**，超大量的可采用冷存储（如归档到对象存储 + 外部表 `postgres_fdw`）。
- 清理操作必须走 DDL 变更流程，不得由应用账号执行。

**4.4.7 历史表使用注意**

- 历史表所在 schema 建议统一使用 `archive`，与主业务 schema 隔离，便于权限与备份策略单独设置。
- 应用账号对历史表原则上只授予 `SELECT` 与 `INSERT`，禁止 `UPDATE` / `DELETE`。
- 历史表数据量通常远大于主表，**必须**按 `operation_time` 做时间分区（参考第 9 章）。
- 查询历史表必须带时间范围条件，禁止全表扫描。

## 5. 字段设计规范

### 5.1 字段类型选择

选择最小、最精确的数据类型，原则是"够用就好"：

| 业务场景 | 推荐类型 | 说明 |
|---------|---------|------|
| 主键ID | `BIGINT` / `BIGSERIAL` | 避免用 `INT` 导致溢出 |
| 分布式ID | `UUID` 或 `VARCHAR(32)` | 使用 `uuid-ossp` 扩展 |
| 小整数状态 | `SMALLINT` | 状态、类型、标志位 |
| 布尔值 | `BOOLEAN` 或 `SMALLINT` | 团队统一，推荐 `SMALLINT` 便于扩展 |
| 金额 | `NUMERIC(20,4)` | 禁止使用 `FLOAT` / `DOUBLE` |
| 短字符串 | `VARCHAR(n)` | 指定合理长度 |
| 长文本 | `TEXT` | 无长度限制，但避免频繁更新 |
| 时间戳 | `TIMESTAMPTZ` | 带时区，会话时区配置为 `Asia/Shanghai`（北京时间） |
| 日期 | `DATE` | 仅需日期时使用 |
| JSON | `JSONB` | 优先用 `JSONB`，不用 `JSON` |
| IP 地址 | `INET` | 内置校验 |
| 枚举 | `SMALLINT` + CHECK | 避免 `ENUM` 类型，变更困难 |
| 二进制 | `BYTEA` | 但大文件建议存对象存储 |

### 5.2 字段设计约束

- 所有字段**优先定义为 `NOT NULL`**，新增字段结合具体情况考虑，并设置合理默认值。`NULL` 值会影响索引效率与聚合计算。
- 字符串字段必须指定长度，禁止无约束的 `VARCHAR`（PG 中等同于 `TEXT`）。
- 金额、汇率等精确数值必须使用 `NUMERIC`（或 `DECIMAL`），禁止使用浮点类型。
- 禁止使用 `MONEY` 类型，其受区域设置影响，不可靠。
- 手机号、身份证号等敏感字段根据具体业务要求决定是否加密存储，长度需考虑加密后膨胀。
- `JSONB` 字段不应作为核心查询条件，如需频繁查询应拆分为独立字段或建立表达式索引。

### 5.3 时间字段规范

- 统一使用 `TIMESTAMPTZ`（带时区），会话时区统一配置为 **`Asia/Shanghai`（北京时间，UTC+8）**。PostgreSQL 在内部仍以 UTC 存储，但客户端读写时会自动按会话时区转换，业务无需关心。
- 禁止使用 `TIMESTAMP`（不带时区）与 `TIMESTAMPTZ` 混用，也禁止使用 `BIGINT` 存储毫秒时间戳。
- 默认值统一使用 `CURRENT_TIMESTAMP`，禁止使用 `NOW()`、`LOCALTIMESTAMP`、`TIMEOFDAY()` 等语义不一致的函数。
- 仅记录日期（不含时间）时使用 `DATE`，仅记录时间（不含日期）时使用 `TIME`。
- 时间字段不要使用 `DEFAULT '0000-00-00 00:00:00'` 这种伪默认值，需要"空"语义时使用 `NULL` 或业务明确的哨兵值。

```sql
-- 推荐
created_at  TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP

-- 不推荐（无时区，易出错）
created_at  TIMESTAMP   NOT NULL DEFAULT NOW()

-- 不推荐（用 BIGINT 存毫秒，丧失类型能力）
created_at  BIGINT      NOT NULL
```

**验证当前会话时区是否正确**：

```sql
SHOW timezone;            -- 应返回 Asia/Shanghai
SELECT NOW();             -- 应返回北京时间
SELECT CURRENT_TIMESTAMP; -- 应返回北京时间，带 +08 时区标识
```

### 5.4 枚举与状态字段

枚举值推荐使用 `SMALLINT` 配合 `CHECK` 约束和字段注释：

```sql
status SMALLINT NOT NULL DEFAULT 1 CHECK (status IN (1, 2, 3)),
COMMENT ON COLUMN t_order.status IS '订单状态：1-待支付, 2-已支付, 3-已取消';
```

不推荐使用 PostgreSQL 的原生 `ENUM` 类型，因为增删枚举值需要 DDL 变更，不够灵活。

---

## 6. 索引规范

### 6.1 索引设计原则

- 每张表**必须**有主键索引。
- 外键字段、常用查询条件字段、排序字段、`JOIN` 连接字段应建立索引。
- 单表索引数量建议控制在 **5 个以内**，最多不超过 **8 个**。索引过多会降低写入性能。
- 区分度低的字段（如性别、状态）不单独建索引，建议放入组合索引后部。
- 组合索引遵循**最左前缀原则**，将高选择性、常用查询条件放在前面。
- 避免在频繁更新的字段上建立索引。
- 字符串字段作为索引时，考虑使用前缀索引或表达式索引。

### 6.2 索引类型选择

PostgreSQL 支持多种索引类型，根据场景选择：

| 索引类型 | 适用场景 |
|---------|---------|
| B-tree | 默认类型，等值和范围查询 |
| Hash | 仅等值查询，PG 10+ 支持 WAL |
| GIN | 数组、JSONB、全文搜索 |
| GiST | 几何类型、范围类型、全文搜索 |
| BRIN | 超大表、数据物理有序（如时间序列） |
| SP-GiST | 非平衡数据结构，如四叉树 |

### 6.3 索引创建建议

```sql
-- 普通 B-tree 索引
CREATE INDEX idx_t_order_user_id ON t_order (user_id);

-- 组合索引
CREATE INDEX idx_t_order_user_status ON t_order (user_id, status, created_at DESC);

-- 唯一索引
CREATE UNIQUE INDEX uk_t_user_email ON t_user (email) WHERE is_deleted = 0;

-- 表达式索引
CREATE INDEX idx_t_user_lower_email ON t_user (LOWER(email));

-- 部分索引（条件索引，节省空间）
CREATE INDEX idx_t_order_pending ON t_order (created_at) WHERE status = 1;

-- JSONB 索引
CREATE INDEX gin_t_product_attr ON t_product USING GIN (attributes);

-- 并发创建索引（生产环境必须使用，避免锁表）
CREATE INDEX CONCURRENTLY idx_t_order_user_id ON t_order (user_id);
```

### 6.4 索引维护

- 生产环境创建、删除索引**必须**使用 `CONCURRENTLY` 选项，避免长时间锁表。
- 定期（如每月）通过 `pg_stat_user_indexes` 查看未使用索引并清理。
- 定期执行 `ANALYZE` 更新统计信息，`REINDEX` 重建膨胀索引。

---

## 7. SQL 编写规范

### 7.1 通用规范

- SQL 关键字全部**大写**（`SELECT`、`FROM`、`WHERE`），对象名小写。
- 每个子句单独一行，便于阅读与 diff。
- 缩进使用 4 个空格，禁止使用 Tab。
- 字段、表名使用完全限定名（`schema.table`）在跨 schema 场景下。
- 禁止使用 `SELECT *`，必须显式列出所需字段。
- SQL 必须添加注释说明业务逻辑。

示例：

```sql
SELECT
    u.id,
    u.username,
    o.order_no,
    o.pay_amount
FROM user.t_user AS u
INNER JOIN order.t_order AS o
    ON o.user_id = u.id
WHERE u.status = 1
  AND o.created_at >= '2026-01-01'
  AND o.is_deleted = 0
ORDER BY o.created_at DESC
LIMIT 100;
```

### 7.2 查询性能规范

- `WHERE` 条件字段类型必须与字段定义一致，避免隐式转换导致索引失效。
- 避免在索引字段上使用函数或运算，如 `WHERE DATE(created_at) = '2026-01-01'`，应改为范围查询。
- `LIKE` 查询避免以 `%` 开头（无法走索引），必要时使用 `pg_trgm` + GIN 索引。
- 避免使用 `NOT IN`、`!=`、`<>`，可能导致索引失效，优先使用 `NOT EXISTS`。
- 分页查询深度较大时（`OFFSET` 超过 1 万），应使用**游标分页**（基于上次最大 ID）替代 `OFFSET`。
- `JOIN` 表数量建议不超过 **5 个**。
- 禁止在生产库执行不带 `WHERE` 条件的 `UPDATE` / `DELETE`。
- 一次性批量操作（插入、更新、删除）应控制在 **1000 行** 以内，大批量分批处理。

### 7.3 高效分页示例

```sql
-- 不推荐（OFFSET 过大时很慢）
SELECT * FROM t_order
ORDER BY id DESC
LIMIT 20 OFFSET 100000;

-- 推荐（游标分页）
SELECT * FROM t_order
WHERE id < :last_id
ORDER BY id DESC
LIMIT 20;
```

### 7.4 禁止的 SQL 写法

- 禁止使用数据库隐式类型转换。
- 禁止在 `WHERE` 中对字段做计算：`WHERE price * 1.1 > 100`。
- 禁止使用 `SELECT ... INTO OUTFILE` 或危险的系统函数。
- 禁止使用子查询返回大结果集做 `IN` 判断，改用 `JOIN` 或 `EXISTS`。
- 禁止滥用 `DISTINCT`，多数场景可通过合理 `JOIN` 和 `GROUP BY` 解决。

### 7.5 UPSERT 规范

PostgreSQL 推荐使用 `INSERT ... ON CONFLICT` 实现幂等写入：

```sql
INSERT INTO t_user (user_no, username, email)
VALUES ('U001', 'alice', 'alice@example.com')
ON CONFLICT (user_no)
DO UPDATE SET
    username = EXCLUDED.username,
    email = EXCLUDED.email,
    updated_at = CURRENT_TIMESTAMP;
```

---

## 8. 事务与并发规范

### 8.1 事务使用原则

- 事务应尽可能**短小精悍**，避免长事务（超过 **5 秒** 视为长事务）。
- 事务内避免包含外部调用（HTTP、RPC、消息队列发送）。
- 事务内操作的表顺序应统一，避免死锁。
- 只读操作不要使用事务（或使用只读事务）。
- 避免在事务中使用 `SELECT FOR UPDATE` 锁住大量行。

### 8.2 隔离级别

PostgreSQL 默认隔离级别为 **Read Committed**，一般业务无需调整。高一致性要求的场景（如账户余额）可使用 `REPEATABLE READ` 或 `SERIALIZABLE`，但要注意序列化冲突重试。

### 8.3 锁的使用

- 优先使用**乐观锁**（版本号/时间戳），而非悲观锁。
- 使用 `SELECT ... FOR UPDATE` 时必须带 `WHERE` 条件，且条件字段上有索引。
- 避免使用表级锁（`LOCK TABLE`）。
- 大批量 DML 操作应分批执行，每批提交，避免长时间持锁。

### 8.4 死锁预防

多表更新时统一加锁顺序（例如按表名字典序、按主键升序）。监控 `pg_stat_activity` 和 `pg_locks`，及时发现锁等待。

---

## 9. 分区与分表规范

### 9.1 分区触发条件

当单表满足以下任一条件时，应评估分区方案：

- 数据量超过 **500 万行**。
- 表大小超过 **10GB**。
- 数据有明显的时间/地域等维度，且查询大多带该维度条件。
- 需要定期归档或删除历史数据。

### 9.2 分区策略选择

PostgreSQL 10+ 支持声明式分区，常用策略：

| 类型 | 适用场景 |
|------|---------|
| RANGE | 时间序列、数值范围（日志、订单） |
| LIST | 枚举值（按地区、按租户） |
| HASH | 均匀分布（高并发写入） |

### 9.3 分区表示例

```sql
-- 按月分区的订单表
CREATE TABLE t_order (
    id          BIGSERIAL,
    user_id     BIGINT      NOT NULL,
    amount      NUMERIC(20,4) NOT NULL,
    created_at  TIMESTAMPTZ NOT NULL,
    PRIMARY KEY (id, created_at)
) PARTITION BY RANGE (created_at);

-- 创建子分区
CREATE TABLE t_order_202601 PARTITION OF t_order
    FOR VALUES FROM ('2026-01-01') TO ('2026-02-01');

CREATE TABLE t_order_202602 PARTITION OF t_order
    FOR VALUES FROM ('2026-02-01') TO ('2026-03-01');
```

### 9.4 分区管理建议

建议使用 `pg_partman` 扩展自动管理分区创建与清理。分区字段必须是主键的一部分。跨分区查询性能较差，应在 `WHERE` 中明确带上分区键条件以启用分区裁剪。

---

## 10. 权限与安全规范

### 10.1 账号管理

下表适用于按用途分设账号的项目。采用启动契约 v2 的新应用遵循 10.2 的专库规则。

| 账号类型 | 用途 | 权限 |
|---------|------|------|
| 应用账号 `app_{project}` | 业务应用访问 | 仅业务 schema 的 DML 权限 |
| 只读账号 `ro_{project}` | 报表、BI 查询 | 仅 SELECT |
| DBA 账号 `dba_{name}` | 数据库管理 | 管理员权限 |
| 开发账号 `dev_{name}` | 开发调试 | 仅非生产环境 |
| 备份账号 `backup` | 备份专用 | REPLICATION + 读权限 |

### 10.2 权限分配原则

- 应用账号**禁止**授予 `SUPERUSER`、`CREATEDB`、`CREATEROLE` 权限。
- 采用启动契约 v2 的新项目每应用每环境一个专库和应用登录。建域需要库 CREATE，建表需要 schema USAGE 和 CREATE。仅在核准目标、对象属主、权限和版本后由受控入口持锁执行受审变更。常驻进程持有对象管理权限，validate 只限制软件行为，不能提供账号隔离。禁止业务通道提供任意 SQL，保留最小业务授权和审计。禁止接管旧库。
- 既有分权项目的生产运行账号**禁止**授予 DDL 权限（`CREATE`、`ALTER`、`DROP`）或对象所有权。DDL 由 DBA 或受控的短时独立迁移身份按审核结果执行。仅已确认的开发专库可由同一开发账号兼任迁移角色。每次新增对象应核对运行权限，审计只追加，归属与历史只读。
- 禁止使用默认账号 `postgres` 直接登录业务库。
- 所有账号密码长度不少于 **16 位**，包含大小写字母、数字、特殊字符。
- 密码每 **90 天** 强制更换，不得重复使用最近 5 次的密码。

### 10.3 授权示例

```sql
-- 创建应用账号
CREATE ROLE app_pay_trade LOGIN PASSWORD 'xxxxxxxx';

-- 授予 schema 使用权限
GRANT USAGE ON SCHEMA order TO app_pay_trade;

-- 授予表 DML 权限
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA order TO app_pay_trade;

-- 授予序列使用权限
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA order TO app_pay_trade;

-- 设置默认权限（未来新建的表自动授权）
ALTER DEFAULT PRIVILEGES IN SCHEMA order
    GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO app_pay_trade;
```

### 10.4 数据安全

- 敏感数据（身份证、手机号、银行卡、密码）**依照业务需求**加密存储。密码使用 `bcrypt`、`argon2` 等强哈希算法，禁止使用 MD5、SHA1。
- 生产库禁止对外网开放，通过堡垒机 + 白名单访问。
- 应用到数据库连接必须使用 SSL/TLS。
- 启用 `pgaudit` 扩展记录审计日志。
- 定期扫描并清理过期账号与权限。

### 10.5 SQL 注入防范

应用层必须使用**参数化查询**（Prepared Statement），禁止字符串拼接 SQL。ORM 框架的原生查询也需严格校验输入。

---

## 11. 备份与恢复规范

### 11.1 备份策略

| 类型 | 工具 | 频率 | 保留期 |
|------|------|------|--------|
| 全量物理备份 | `pg_basebackup` / `pgBackRest` | 每周 1 次 | 30 天 |
| 增量/WAL 归档 | WAL 归档 | 持续 | 30 天 |
| 逻辑备份 | `pg_dump` | 每日 1 次 | 7 天 |
| 归档备份 | 冷存储 | 每月 1 次 | 1 年 |

核心业务必须配置**主从复制**（流复制），从库延迟控制在 1 秒内。建议部署跨机房/跨区灾备副本。

### 11.2 恢复演练

每季度至少执行一次**恢复演练**，验证备份可用性与 RTO/RPO 指标是否达标。演练记录需归档保存。

### 11.3 误操作防范

- 生产环境执行 `DELETE` / `UPDATE` / `DROP` 前必须先执行 `SELECT` 确认范围。
- 禁止在生产环境直接执行未经评审的 SQL。
- 使用 `BEGIN` + `ROLLBACK` 模式先演练再提交。
- 启用 `pg_dirtyread` 或闪回工具（如 `pg_dirtyread`、自定义触发器日志）应对误删。

---

## 12. 运维与变更规范

### 12.1 DDL 变更流程

所有生产环境的 DDL 变更必须遵循以下流程：

1. 开发人员提交变更申请（含目的、影响范围、SQL、回滚方案）。
2. DBA 评审 SQL 与性能影响。
3. 测试环境验证。
4. 变更窗口期执行，执行前确认备份。
5. 上线后监控数据库关键指标（QPS、延迟、连接数）。

### 12.2 DDL 执行注意事项

- 大表 `ALTER TABLE ADD COLUMN` 如指定 `DEFAULT` 非常量值，PG 11 以下会重写整张表，应先不带默认值添加，再 `UPDATE`，最后 `SET DEFAULT`。
- `ALTER TABLE` 修改字段类型、添加 `NOT NULL` 约束会锁表，建议使用新增字段 + 双写 + 数据迁移 + 切换的平滑方案。
- `DROP INDEX` / `DROP TABLE` 必须使用 `IF EXISTS`。
- 重命名表或列前必须评估对所有依赖（视图、函数、应用代码）的影响。

### 12.3 监控指标

必须监控的核心指标：

- 连接数、活跃连接数、等待连接数
- QPS、TPS、慢查询数量
- 主从复制延迟
- 磁盘空间使用率（告警阈值 75%，严重 85%）
- 表膨胀率、索引膨胀率
- `pg_stat_activity` 中长事务、等待锁会话
- Buffer Cache 命中率（目标 > 99%）

### 12.4 慢查询治理

- 设置 `log_min_duration_statement = 1000`（记录超过 1 秒的 SQL）。
- 使用 `pg_stat_statements` 扩展统计 SQL 执行情况。
- 每周输出 Top 20 慢 SQL 报告，由对应业务组优化。

### 12.5 VACUUM 与 ANALYZE

- 确保 `autovacuum` 始终开启。
- 大表（超过 1000 万行）可单独调整 `autovacuum_vacuum_scale_factor`。
- 每周对核心表执行 `VACUUM ANALYZE`。
- 表膨胀严重时（死元组比例超过 20%）使用 `pg_repack` 在线重建。

---

## 13. 附录

### 13.1 常用数据类型对照表

| 业务类型 | PostgreSQL 类型 | 大小 | 说明 |
|---------|----------------|------|------|
| 主键ID | `BIGSERIAL` | 8 字节 | 自增长整数 |
| 分布式ID | `UUID` | 16 字节 | 需启用 `uuid-ossp` |
| 小状态码 | `SMALLINT` | 2 字节 | 范围 -32768 ~ 32767 |
| 普通整数 | `INTEGER` | 4 字节 | -21 亿 ~ 21 亿 |
| 金额 | `NUMERIC(20,4)` | 变长 | 精确十进制 |
| 短字符串 | `VARCHAR(n)` | 变长 | 指定最大长度 |
| 长文本 | `TEXT` | 变长 | 无长度限制 |
| 时间戳 | `TIMESTAMPTZ` | 8 字节 | 带时区 |
| 日期 | `DATE` | 4 字节 | 仅日期 |
| 布尔 | `BOOLEAN` | 1 字节 | true/false |
| JSON | `JSONB` | 变长 | 二进制 JSON，可索引 |
| 数组 | `type[]` | 变长 | 如 `INT[]` |
| IP | `INET` | 7/19 字节 | 支持 IPv4/IPv6 |

### 13.2 PostgreSQL 保留字（部分）

应避免使用的常见保留字：`user`、`order`、`group`、`table`、`type`、`desc`、`asc`、`limit`、`offset`、`select`、`from`、`where`、`join`、`all`、`any`、`check`。完整列表参考 [官方文档](https://www.postgresql.org/docs/current/sql-keywords-appendix.html)。

### 13.3 推荐扩展（Extension）

| 扩展名 | 用途 |
|--------|------|
| `uuid-ossp` | UUID 生成 |
| `pgcrypto` | 加密函数 |
| `pg_stat_statements` | SQL 统计 |
| `pg_trgm` | 模糊查询 / 相似度 |
| `pgaudit` | 审计日志 |
| `pg_partman` | 分区管理 |
| `pg_repack` | 在线表重建 |
| `postgis` | 地理信息（按需） |

### 13.4 完整建表最佳实践示例

```sql
-- 订单表：包含主键、业务唯一键、索引、分区、注释
CREATE TABLE order.t_order (
    id             BIGSERIAL,
    order_no       VARCHAR(32)    NOT NULL,
    user_id        BIGINT         NOT NULL,
    product_id     BIGINT         NOT NULL,
    quantity       INTEGER        NOT NULL DEFAULT 1,
    unit_price     NUMERIC(20,4)  NOT NULL,
    pay_amount     NUMERIC(20,4)  NOT NULL,
    currency       VARCHAR(8)     NOT NULL DEFAULT 'CNY',
    status         SMALLINT       NOT NULL DEFAULT 1,
    remark         VARCHAR(500),
    extra_info     JSONB,
    is_deleted     SMALLINT       NOT NULL DEFAULT 0,
    created_at     TIMESTAMPTZ    NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at     TIMESTAMPTZ    NOT NULL DEFAULT CURRENT_TIMESTAMP,
    created_by     VARCHAR(64),
    updated_by     VARCHAR(64),
    PRIMARY KEY (id, created_at)
) PARTITION BY RANGE (created_at);

-- 业务唯一索引
CREATE UNIQUE INDEX uk_t_order_order_no ON order.t_order (order_no, created_at);

-- 常用查询索引
CREATE INDEX idx_t_order_user_id    ON order.t_order (user_id, created_at DESC);
CREATE INDEX idx_t_order_status     ON order.t_order (status) WHERE is_deleted = 0;
CREATE INDEX gin_t_order_extra_info ON order.t_order USING GIN (extra_info);

-- 表与字段注释
COMMENT ON TABLE  order.t_order IS '订单主表，按月分区';
COMMENT ON COLUMN order.t_order.id         IS '主键ID';
COMMENT ON COLUMN order.t_order.order_no   IS '订单号，业务唯一';
COMMENT ON COLUMN order.t_order.user_id    IS '用户ID';
COMMENT ON COLUMN order.t_order.product_id IS '商品ID';
COMMENT ON COLUMN order.t_order.pay_amount IS '实付金额';
COMMENT ON COLUMN order.t_order.currency   IS '币种，ISO 4217';
COMMENT ON COLUMN order.t_order.status     IS '订单状态：1-待支付, 2-已支付, 3-已发货, 4-已完成, 5-已取消, 6-已退款';
COMMENT ON COLUMN order.t_order.extra_info IS '扩展信息，JSON 格式';
```

### 13.5 Code Review 检查清单

DBA / Tech Lead 在评审数据库相关改动时，应核对以下要点：

- 命名是否符合本规范（表前缀、字段风格、索引前缀）
- 是否包含标准审计字段（`created_at`、`updated_at`、`is_deleted`）
- 并发更新场景是否正确使用了 `version` 乐观锁字段
- 是否有主键、必要的唯一约束与索引
- 字段类型、长度、NOT NULL、默认值是否合理
- 时间字段是否统一使用 `TIMESTAMPTZ` 且会话时区为 `Asia/Shanghai`
- 是否有 `COMMENT` 注释
- 敏感字段是否加密或脱敏
- 大表是否考虑分区方案
- 是否需要设计归档表 / 变更历史表，且符合 4.4 节规范
- SQL 是否可能产生全表扫描、隐式转换、笛卡尔积
- DDL 是否有锁表风险，是否提供回滚方案
- 权限授予是否遵循最小权限原则

### 13.6 创建数据库完整示例

以下示例演示从零创建一个生产可用数据库的完整步骤，按顺序执行，包含：创建角色、创建数据库、配置时区、创建 schema、启用扩展、授予权限、设置默认权限。

**场景**：为"支付交易"业务线创建数据库 `pay_trade_prod`，应用账号 `app_pay_trade`，只读账号 `ro_pay_trade`。

**步骤 1：以 DBA 身份登录并创建应用角色**

```sql
-- 应用账号：业务读写
CREATE ROLE app_pay_trade
    LOGIN
    PASSWORD 'Please_Change_Me_Str0ng!'
    CONNECTION LIMIT 200
    VALID UNTIL '2027-01-01';

-- 只读账号：报表 / BI 查询
CREATE ROLE ro_pay_trade
    LOGIN
    PASSWORD 'Read0nly_Str0ng_Pwd!'
    CONNECTION LIMIT 50
    VALID UNTIL '2027-01-01';

-- 业务 owner 角色（不登录，仅用于持有对象）
CREATE ROLE own_pay_trade NOLOGIN;
GRANT own_pay_trade TO app_pay_trade;
```

**步骤 2：创建数据库**

```sql
CREATE DATABASE pay_trade_prod
    WITH OWNER        = own_pay_trade
         ENCODING     = 'UTF8'
         LC_COLLATE   = 'en_US.UTF-8'
         LC_CTYPE     = 'en_US.UTF-8'
         TEMPLATE     = template0
         CONNECTION LIMIT = 500;

COMMENT ON DATABASE pay_trade_prod IS '支付交易业务生产库';
```

**步骤 3：配置时区（北京时间）**

```sql
-- 数据库级别：所有新会话默认使用北京时间
ALTER DATABASE pay_trade_prod SET timezone TO 'Asia/Shanghai';

-- 角色级别（双保险，避免实例默认时区被改动影响业务）
ALTER ROLE app_pay_trade SET timezone TO 'Asia/Shanghai';
ALTER ROLE ro_pay_trade  SET timezone TO 'Asia/Shanghai';

-- 其他建议的会话级参数
ALTER DATABASE pay_trade_prod SET lock_timeout            TO '3s';
ALTER DATABASE pay_trade_prod SET statement_timeout       TO '30s';
ALTER DATABASE pay_trade_prod SET idle_in_transaction_session_timeout TO '60s';
```

**步骤 4：切换到新库，启用扩展**

```sql
\c pay_trade_prod

CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS pgcrypto;
CREATE EXTENSION IF NOT EXISTS pg_stat_statements;
CREATE EXTENSION IF NOT EXISTS pg_trgm;
-- 按需启用
-- CREATE EXTENSION IF NOT EXISTS pg_partman;
-- CREATE EXTENSION IF NOT EXISTS pgaudit;
```

**步骤 5：创建业务 schema**

```sql
CREATE SCHEMA IF NOT EXISTS trade    AUTHORIZATION own_pay_trade;
CREATE SCHEMA IF NOT EXISTS account  AUTHORIZATION own_pay_trade;
CREATE SCHEMA IF NOT EXISTS archive  AUTHORIZATION own_pay_trade;  -- 历史归档专用

COMMENT ON SCHEMA trade   IS '交易订单模块';
COMMENT ON SCHEMA account IS '账户资金模块';
COMMENT ON SCHEMA archive IS '历史归档模块，存储 his_ 前缀的归档表';

-- 回收 public 默认权限，禁止业务在 public 下建表
REVOKE CREATE ON SCHEMA public FROM PUBLIC;
REVOKE ALL     ON DATABASE pay_trade_prod FROM PUBLIC;
```

**步骤 6：授予权限**

```sql
-- 允许连接数据库
GRANT CONNECT ON DATABASE pay_trade_prod TO app_pay_trade, ro_pay_trade;

-- 允许使用 schema
GRANT USAGE ON SCHEMA trade, account, archive TO app_pay_trade, ro_pay_trade;

-- 应用账号：DML 权限
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES    IN SCHEMA trade, account TO app_pay_trade;
GRANT USAGE, SELECT                  ON ALL SEQUENCES IN SCHEMA trade, account TO app_pay_trade;

-- 应用账号对归档 schema 仅允许 SELECT + INSERT（归档表不允许 UPDATE/DELETE）
GRANT SELECT, INSERT ON ALL TABLES    IN SCHEMA archive TO app_pay_trade;
GRANT USAGE, SELECT  ON ALL SEQUENCES IN SCHEMA archive TO app_pay_trade;

-- 只读账号：全库 SELECT
GRANT SELECT ON ALL TABLES IN SCHEMA trade, account, archive TO ro_pay_trade;

-- 未来新建的对象自动授权（必须以 owner 身份执行）
ALTER DEFAULT PRIVILEGES FOR ROLE own_pay_trade IN SCHEMA trade, account
    GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES    TO app_pay_trade;
ALTER DEFAULT PRIVILEGES FOR ROLE own_pay_trade IN SCHEMA trade, account
    GRANT USAGE, SELECT                  ON SEQUENCES TO app_pay_trade;

ALTER DEFAULT PRIVILEGES FOR ROLE own_pay_trade IN SCHEMA archive
    GRANT SELECT, INSERT ON TABLES    TO app_pay_trade;
ALTER DEFAULT PRIVILEGES FOR ROLE own_pay_trade IN SCHEMA archive
    GRANT USAGE, SELECT  ON SEQUENCES TO app_pay_trade;

ALTER DEFAULT PRIVILEGES FOR ROLE own_pay_trade IN SCHEMA trade, account, archive
    GRANT SELECT ON TABLES TO ro_pay_trade;
```

**步骤 7：验证**

```sql
-- 检查时区
SHOW timezone;                 -- Asia/Shanghai
SELECT now();                  -- 应为当前北京时间

-- 检查扩展
\dx

-- 检查 schema
\dn

-- 检查角色
\du app_pay_trade
\du ro_pay_trade

-- 以应用账号登录测试
\c pay_trade_prod app_pay_trade
SELECT current_database(), current_user, current_schema(), now();
```

**步骤 8：客户端连接串示例**

```
jdbc:postgresql://db-host:5432/pay_trade_prod?currentSchema=trade&ApplicationName=pay-trade-svc&sslmode=require
```

连接池建议配置（以 HikariCP 为例）：

```
maximumPoolSize       = 20
connectionTimeout     = 3000ms
idleTimeout           = 600000ms
maxLifetime           = 1800000ms
connectionInitSql     = SET timezone = 'Asia/Shanghai'
```

---

## 14. 版本历史

| 版本 | 日期 | 作者 | 变更说明 |
|------|------|------|---------|
| v1.0 | 2026-04-17 | DBA 团队 | 初版发布 |
| v1.1 | 2026-04-17 | DBA 团队 | 1) 新增 4.4 历史表（归档表 / 变更历史表）规范；2) 4.2 新增乐观锁 `version` 字段要求；3) 时区统一为 `Asia/Shanghai` 北京时间（3.2 / 5.1 / 5.3）；4) 附录新增 13.6 创建数据库完整示例 |

---

> 本规范为团队协作基线，所有项目组必须遵守。规范将根据实际执行情况与 PostgreSQL 版本演进持续迭代。如有疑问或改进建议，请联系 DBA 团队。
