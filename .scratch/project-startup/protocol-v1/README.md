# project_meta v1 交接

[精确 DDL](project-meta.sql) 由各模板原样自包含，后续变更先联审。仅部署批准的空库在固定库锁内执行一次，调用方管理事务。严禁空库判断前执行、IF NOT EXISTS 接管、把本目录当成在线迁移或在构建中连库。[最小样例](example.sql) 仅演示协议，省略真实工具历史与权限，禁止用于项目。[目标样例](target.example.json) 所有数据均为构造值。

## 角色、域与历史

- database_owner 在同一事务中插入且只允许 true 单例。项目标识用初始化器 ASCII kebab-case。service_id 用 C1 模板 ID。application 域同时只允许一种应用后端，且与 light_app 互斥。Python 为 app，Java 按实际固定主 schema。Agent 的 agentscope、agent_app、light_app 及另行批准的业务域各自以 schema 名作 domain_id 和单流 stream_id。无业务表的独立 SQLite 不走此协议。
- managed_domain 只保存归属、引擎与预先批准的登录角色。**历史位置、基线和状态统一在 revision_stream**，避免同 schema 双流时重复定义。Java 使用 framework / business，各在 java_framework_history / java_business_history 的 flyway_schema_history。Python 为 app.alembic_version / app.alembic_business_version。Agent 沿用本域 alembic_version。工具版本均为原始字符串，首次 p_from 传 SQL NULL，业务依赖 p_requires 为受审框架范围文本，无依赖为 NULL。多域按依赖顺序且全验通过才就绪。
- 可信 project_meta 所有者在预检和确认后的事务中按绑定参数调用 approve_domain(schema,service,domain,engine,migration_login,runtime_login)，已登记的域只复核，不覆盖。首次单账号本机可由同一开发者完成。后续同库追加如迁移身份不同须由元数据所有者预先批准对应域。角色来自实际 session_user 和部署方的受信角色映射，禁止用 SET ROLE 冒充。生产运行角色不得是所有者、迁移成员或拥有间接 DDL。拒绝默认 ACL 泄露给未获准角色。
- approve_domain 给两个登录角色元数据 USAGE 与四表只读，迁移登录另获 begin_stream 和 finish_stream 执行权。函数按 session_user 和受管 schema 限定，禁止普通运行登录修改登记。业务、审计、工具历史按各自模板每次新增对象清单单独精确授权；此 SQL 不替代版本授权。管理表、主键关联索引、one_session_owner 和三个函数是 project_meta 允许的用户对象，自动产生的约束索引、行类型与内部触发器按系统目录的实际依赖识别。
- 版本起点和依赖、实际历史、结构、对象范围、权限均由服务预检，锁内复查后由该域迁移账号调用 begin_stream(schema,stream,history_schema,history_table,baseline,from,target,requires,objects)。objects 为完整目标 JSON 数组，元素含 kind、object_name，约束和触发器另含 parent_name。名称用目录原值，清单列出业务表、分区、视图、序列、索引等，类型枚举见 DDL。工具表和附属对象依 history_schema、history_table 另作固定清单，隐式对象须核实依赖。未知对象停止。禁止把库内当前扫描结果直接当授权清单。
- preparing 期间 revision 为已完成起点，target 为批准终点。已经 preparing 时不能重复 begin，须核准相同计划、检查工具已提交前缀和对应版本结构后继续。缺历史但已有业务对象、工具失败或范围冲突均停止。受控执行完成且历史、结构、授权复验通过才调用 finish_stream(schema,stream,target)。同版 ready 不再写。运行身份复读登记与实际历史。DDL 和最小样例已在内存 PGlite 检查，真实多连接、并发和工具仍需专库验证。

### 依赖编码

begin_stream 的 p_requires 写入 requires_framework。没有依赖时传 SQL NULL。有依赖时使用非空 JSON 数组文本，每项只含 schema_name、stream_id 和 revisions。后者为非空、无重复的兼容修订字符串列表。例如下列业务流要求 app 框架处于两个获准版本之一。

```json
[{"schema_name":"app","stream_id":"framework","revisions":["001","002"]}]
```

按解析后的内容比对，忽略字段顺序和排版。各项必须同时满足，每项以实际工具版本精确匹配列表中的任一字符串，不按字典序或数字范围推断。拒绝未知字段、重复键、重复依赖、未知域或流、空列表、非字符串、冲突、循环及不兼容版本。升级前核对当前与计划版本，执行后复核真实历史。Agent 业务扩展在登记前按 v1 审核名称，旧工程提示独立接管。

已登记修订的依赖不可在同一修订号下扩宽或刷新。即使没有 DDL，兼容性变化也要新增业务修订。写前以原登记依赖校验实际起点，再按本次目标声明校验待执行的业务修订和最终组合。未参与升级的流仍用原登记依赖约束目标。比如业务 001 只兼容框架 003，框架将升至 004 时，应新增兼容 004 的业务 002；直接更改 001 或只升级框架须在写前阻塞。中断时只允许按已登记目标续迁，完成前禁止就绪。生产短任务交接绑定本次各受管流实际目标，接收端独立比对登记、工具历史、结构和权限。

## 目标与锁

setup 只离线补配置、安装并 check。dev start 先检查全部选中服务，再按顺序前台调用服务 prepare <E>，由服务组合 inspect、确认、prepare 和会话方按需 admin-init，最终成功码 0 表示该服务前置步骤全部完成。start 独立重验。单服务返回 1 表示阻塞或执行失败，2 表示参数或协议错误。status 沿用旧语义。

DATABASE_TARGET_FILE 是本服务私有 JSON。仅首次空库确认后、取得固定会话锁 (1095782476,1) 并复查仍空时分配随机 UUID，写入 database_owner 并提交，随后以运行连接复读，原子新建本机绑定。已有登记和并发第二方复用登记值，不重复分配。非交互首次批准的文件可仅缺 database_id，完成后由部署方安全收取实际绑定。已绑定冲突停止，不覆盖。首管另取事务锁 (1095782476,2)，顺序先库再首管。域工具锁保留。

approved_routes 每条同时匹配受控连接 host、port 和实际 inet_server_addr、inet_server_port、pg_database.oid。路由由本机首次受控确认或部署方只读投递，不能信任应用传入的任意代理声明。跨主机或生产还须部署方验证服务器身份与受信 TLS 或批准的代理映射，instance_id 由该环境分配，克隆、切换、无法证明时停下重核。仅库名、UUID、同 IP 均不单独放行。数据库名由 current_database 实测。首次确认前全程只读，不写入元数据。

两固定会话各持独立正 63 位随机 bigint advisory 锁（单参数，区别于固定双参数），交叉核实 pg_locks 的 locktype='advisory'、database=本库 OID、pid=对端 pg_backend_pid()、classid/objid=该键高低 32 位、objsubid=1、granted 且 mode='ExclusiveLock'，释放后交叉复查消失。锁冲突、不可见、事务池漂移、PID 变化和断连即停止。工具每条新物理连接先与持锁连接同样复验。聚合预检完成前不调用迁移工具。

## 生产与一次性交接

生产默认 validate。独立 db-migrate 与显式 auto 复用短时进程和同一修订，只有任务身份能读 DATABASE_MIGRATION_CREDENTIAL_FILE。Python 严格 JSON 键为 driver、host、port、database、username、password、ssl，driver 分别为 postgresql+psycopg 与 postgresql+asyncpg，ssl 用受审枚举，禁止附加连接选项。Java 用 jdbc_url、username、password。首管输入单独隐藏输入或受控一次性文件，字段 username、display_name、password，可按需附 xinjing_subject。禁止传给常驻进程。

每次 auto 由受信部署启动器持有本次短任务的进程或编排作业句柄，生成一次性随机挑战，绑定本次服务、环境、目标 UUID 和版本。仅通过此次私有管道或编排器本次独立 job 的关联结果核对挑战和成功退出，随即销毁句柄及输入，启动同次受管的运行单元。常驻端无权获取迁移文件，独立只读复验。已有 job、环境布尔、常驻成功文件、跨次复用挑战和直接绕过启动器均不能放行。重启必须重走启动器；切回 validate 无需该交接。容器使用分离任务与常驻容器，不能复用旧的成功退出状态。

离线测试可在项目外已安装 PGlite 0.6.4 时运行 node test.mjs <本地模块入口路径>，仅创建内存数据库。不得将测试依赖、样例目标或测试角色打入应用包。
