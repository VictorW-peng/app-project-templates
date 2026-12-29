# PostgreSQL 同库登记 v2 提案

[参考 SQL](project-meta.sql) 使用 UTF-8、LF，无 BOM。[结构预期](shape.json) 为审阅输入，列描述沿用 columns.sql，用户对象沿用 inventory.sql。SQL 须由三个模板各自携带，禁止运行时读取本目录或其他仓库。协议从空库开始，无旧版升级入口。已在 PostgreSQL 17 专库回滚验证目录和函数体。配套应用分别携带 reviewed.sql 与 reviewed.json，独立核验元数据和助手已审修订的真实定义。来源为 Agent 84a0e92 的 v2 审阅清单，不从运行目标生成批准文件。

## 目标文件

[后端首次批准](approval.example.json)、[后端已绑定](target.example.json)、[Agent 已绑定](agent-target.example.json) 均为构造数据。两个服务分别交付文件。首次仅允许省略 database_id，不接受 null。严格 UTF-8 JSON 对象，拒绝重复键、未知字段、类型转换、链接及超过 64 KiB 的文件。format 是整数 1，dedicated 是布尔值，写入要求 true。非空 domains 精确匹配服务选域且无重复。后端只有 application，Agent 以已选 schema 命名。database_id 为规范小写 UUID。

可选 approved_empty_schemas 为不重复的合法 schema 名字符串数组，缺省等同空数组。仅受控批准方在 Infra 同时预建两方空域时列出对端合法预留域，不能包含自身域、系统域、元数据或历史域，不能据此代管。见[后端预留助手域](backend-reserved.example.json)和[助手预留 Python 域](agent-reserved.example.json)。domains 仍仅列本服务的域。未登记的预留域须确实为空且属主符合下文预建规则，出现任一对象即拒绝。已登记的域无条件转入完整归属、历史、清单和权限校验。默认空 public 按原规则，其他未获批准的空域拒绝。普通交互不要求开发者填写预留名单。

每条 approved_routes 只含连接 host、port 和实测 server_addr、server_port、database_oid。host 非空，server_addr 为实测 IP，端口为 1 至 65535 的整数，OID 为 1 至 4294967295 的整数。路由非空且无重复。匹配完整元组，同时比对实际库名、项目、环境、实例和已登记标识。内网或回环首次交互由 local 或 test 终端显示证据，输入 yes 后才核准。instance_id 使用已有登记或实测 server_addr:server_port，部署方可预先指定受信实例名。生产或无终端必须预置，代理、TLS 和克隆证据不足时须重新核准。不同入口不隐式互认路由。

## 调用顺序

1. 只读检查后获取库锁 (1095782476, 1)，持锁复查路由、实际登录、版本、历史、结构、权限、依赖和目标文件。独立物理连接还须在锁会话存活时交叉证明同库。未绑定时先验证同目录安全创建和原子替换能力，绑定冲突停止。首管另用事务锁 (1095782476, 2)，顺序在库锁之后。
2. 仅首建者在获准的空库事务中执行参考 SQL 并登记单例，显式传 project_id、environment、instance_id、database_name 和新分配的 database_id。format_version 默认 2，application_role 默认 session_user。复用时验证 current_user = session_user = 应用登录 = 两表的 application_role。拒绝协议 1、缺失登记和未知结构。元数据 schema、函数、表、索引、工具历史与业务对象须归应用登录。仅已批准的预建应用 schema 还可由当前库所有者或 pg_database_owner 持有，并另验 USAGE 和 CREATE。缺域另需库 CREATE。
3. 仅追加本服务已批准且尚未占用的域，调用 approve_domain(schema, service, domain, engine)。例如 approve_domain('app','python-backend','application','alembic') 或 approve_domain('agentscope','agent','agentscope','alembic')。不传登录，不改授权，三个函数均用 SECURITY INVOKER。应用域与 light_app 互斥。schema 只划分职责，共用登录可管理同库对象，validate 不能收回权限。
4. begin_stream(schema, stream, history_schema, history_table, baseline, from, target, requires, objects) 首次 from 传 NULL。objects 是受审目标 JSON 数组，元素为 kind、object_name 和按需提供的 parent_name。约束和触发器必须给父表。工具表、索引及约束另验，禁止从未核准的现库反向生成清单。preparing 标记尚未完成。仅在工具执行和复验通过后 finish_stream(schema, stream, target)。同版 ready 跳过写入。其他服务未完成时阻断，本域中断需按已审核的完全匹配计划恢复。
5. 提交后再次读取真实归属，原子写回本服务目标。若中断，下次重新核验原批准、实测证据和库内归属，复用已登记 UUID，不重复首建。已匹配绑定的重启不写目标目录。失败禁止自动降级或改历史。

| 服务 | schema 与 domain | stream | history |
| --- | --- | --- | --- |
| java-backend | 实际主域，默认 public，domain 为 application | framework 或 business | java_framework_history 或 java_business_history 下的 flyway_schema_history |
| python-backend | app，domain 为 application | framework 或 business | app 下的 alembic_version 或 alembic_business_version |
| agent | agentscope、agent_app、按组合选择的 light_app 或单独核准的业务域 | 与 schema 同名 | 本域 alembic_version |

requires_framework 无依赖用 SQL NULL，有依赖用非空 JSON 数组文本，例如 `[{"schema_name":"app","stream_id":"framework","revisions":["004"]}]`。逐项核对当前和计划组合，字符串精确匹配，拒绝未登记域、重复、循环与冲突。变更依赖须新业务修订。外域同样要求历史完整、清单一致、属主正确、状态 ready，禁止仅按 schema 名跳过验证。

[用例清单](cases.json) 中双向追加均应得到同一库标识、一个登录负责域和各域独立历史。每种拒绝场景都应保留原库及原批准文件。只读重启指目标目录只读，显式 auto 仍在库内持锁检查并执行受审增量。样例不含真实登录信息，也不构成数据库操作授权。
