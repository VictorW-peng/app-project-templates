# PostgreSQL 首次启动与数据库交付

## 开发和测试

从模板复制时保留 startup.json、三份公开环境配置、脚本、迁移资源与业务计划。用稳定的 PROJECT_ID 关联同一项目。应用由环境提供方取得专库、受审路由及账号，不建库或创建角色。开发者只在私有覆盖或进程中补齐配置。Windows 原生使用 .\service.ps1，支持 local 与 test。以下命令在服务根目录运行。

```bash
bash service.sh install
bash service.sh check local
bash service.sh prepare local
bash service.sh start local
```

check 只做离线检查。prepare 先检查实际目标，首次交互须逐项核对脱敏库名、环境、服务端与 schema，再输入 yes。local 仅在已确认专库默认 auto。test 默认 validate，确认专用后可显式设 DATABASE_MIGRATION_MODE=auto。第二位开发者确认原目标后复用登记，避免重复执行已成功版本。未完成首管时按提示隐藏输入，或仅向此任务提供 FIRST_ADMIN_FILE 指向受保护的 UTF-8 JSON，包含 username、display_name、password，仅芯境通道另需确证的 xinjing_subject。口令 8–256 字符且最多 72 个 UTF-8 字节。开通中断后用 admin-init 恢复，完成后撤除输入。运行身份首次登录后检查 /api/auth/me、角色和退出。新建或追加助手不自动给普通成员助手权限。

check、prepare、db-inspect、db-prepare、db-validate、db-migrate 和 admin-init 支持末尾追加 `-Json`（Windows）或 `--json`（Bash）。此时只返回一行脱敏协议 v1 结果，完成返回 0，阻塞或执行失败返回 1，参数或协议错误返回 2。细分动作可能报告 pending，按 next 继续；prepare 成功须无待办。机器调用不读取终端口令，首次确认与开通应使用交互入口或预先受控投递文件。

## 目标核准

DATABASE_TARGET_FILE 是私有目标文件。首次非交互部署由提供方单独投递，示例仅展示结构。生产必须核验真实实例、受信 TLS 或批准的代理映射，不能从应用自报的地址推定信任。主机和端口对应连接配置，server_addr、server_port、database_oid 对应实际 PostgreSQL 连接。多条路由逐条核准。实例迁移、克隆或代理变化需重新核对。禁止把文件打入制品或提交。

```json
{"format":1,"project_id":"sample","environment":"production","instance_id":"reviewed-host","database_name":"sample_prod","dedicated":true,"domains":["application"],"approved_routes":[{"host":"db.example.invalid","port":5432,"server_addr":"192.0.2.4","server_port":5432,"database_oid":10001}]}
```

只有首次核准可缺 database_id。首次空库分配 UUID 并写回。迁移方需有私有目录写入权限，运行方只读核准后的目标。Linux 原生双用户首迁前由部署方设专用组，仅含迁移和运行两个用户。目标目录归迁移用户及该组，权限 0750，核准文件同属主和组，权限 0640。原子写回保留该组只读权限。迁移凭据另存于运行方不可进入的目录，权限 0600。禁止共享给其他用户。后续生产升级使用既有绑定。失去绑定或与 project_meta 登记不符时停止，核准原路由、项目、实例和 UUID 后再恢复。不要删除登记重新开始。

## 生产部署和回退

- 默认 validate。先备份数据库、身份与部署配置，在隔离目标演练恢复，核准发布窗口并隔离写流量。用 db-inspect production 核实归属，以 db-validate production 比较版本、结构、角色和首管。待开通时仅数据库校验可完成。旧库无登记或含未解释对象时停止，由 DBA 另行评估接管，禁止伪造历史。
- 独立路径由部署方只给一次性任务注入 DATABASE_MIGRATION_CREDENTIAL_FILE，指向受保护且无链接的 UTF-8 JSON。仅允许 driver、host、port、database、username、password、ssl。driver 用 postgresql+psycopg，port 是整数，ssl 取 disable、require、verify-ca 或 verify-full。 任务还需正常运行连接。用 bash service.sh db-migrate production，成功后撤除迁移输入，再用运行账号复验并按需 admin-init production，最后按原入口启动。镜像短命令用 python -m app.bootstrap.database 加动作名，只给迁移任务挂独立文件，首次登记还需目标目录可写。
- 持续 auto 必须每次托管重启都提供独立迁移身份。Linux 原生由受信部署启动器以 root 运行 bash service.sh run production，显式设置 DATABASE_MIGRATION_MODE=auto，设置两个非 root 账号 SERVICE_MIGRATION_USER、SERVICE_RUNTIME_USER，安装 util-linux 的 runuser。迁移文件仅任务账号可读，服务账号须不可读。不要给常驻账号提权。生产 auto 使用这一前台入口由外部监督器管理，不用后台 start 或 restart。
- 发布 Compose 用 DATABASE_TARGET_DIR 挂载受控目录，内有 production.json。生产默认 activate 保持只读校验。显式 auto 在切离旧实例后由监督器前台运行 bash deploy.sh activate-auto，进程设置 DATABASE_MIGRATION_MODE=auto 和迁移文件指针。只给短任务挂载独立文件，权限须允许镜像 UID 10001 读取。常驻容器仅只读挂载目标目录。短任务与运行方通过专用管道和当前登录持有的随机锁交接，任务退出成功后运行方重新只读核验。禁止在常规配置中放两种一次性指针，禁止重用任务输出。切回 validate 时撤除迁移身份、重走普通入口。
- 发布后核实探针、实际登录通道、查询、权限与审计。失败时停止放量，保留脱敏阶段和实际工具历史。确认旧版兼容后才回切。否则恢复备份到另行批准的目标，核准身份、路由和数据后重新校验。禁止自动降级、删表、清空历史、补写成功标记或重放业务种子。
- 显式 disabled 由外部管理，版本未经验证，仍需正常访问和有效首管。Oracle 继续既有 DBA 流程，不使用 PostgreSQL 自动迁移。

## DBA 审阅材料

仅审阅。不要把单个 SQL 文件直接导入目标。真实执行经同版 db-migrate 或受控 auto，按实际成功起点只应用其后的已审版本。固定库锁 (1095782476,1) 串行复核，首管另取 (1095782476,2)。不同连接双向核验随机锁。project-meta.sql 初次建立受管域，approve_domain 固定迁移与运行登录，begin_stream 和 finish_stream 记录授权目标与实际完成状态。其他域追加须事先批准，不跨域代写。运行账号无 DDL 和登记写权，历史只读，审计不得改写。新增表逐个列出允许操作，禁止默认全表授权。每次升级同时审查对象清单、角色权限、依赖与回退条件。

Python 3.13.x 使用 Alembic 1.20.1、Mako 1.4.3（均为 MIT）及 MarkupSafe 3.0.4（BSD-3-Clause）。Linux x86_64 cp313 的这三个新增 wheel 共约 365 KiB。默认离线包需连同 wheels 目录交付，index 模式在目标机使用获准依赖源。审阅 src/app/db/startup 下的 001.sql、002.sql、003.sql、004.sql、framework/versions、shape.json、objects-*.json、permissions.py 和 runtime-role.sql。空库到 001 为应用表、基础权限和序列，001 到 002 为芯境，002 到 003 为助手可分配权限，003 到 004 加入首管保留号双向约束。框架和业务分别写 app.alembic_version、app.alembic_business_version，使用同一受检事务。business/plan.json 初始为空，在 business/versions 新增独立线性 Alembic 修订，按顺序填写 revision、objects、grants、framework。

业务计划为数组，每项 objects 是该版本完整对象清单，按框架清单的 kind、object_name、parent_name 格式列出包括约束与索引在内的所有对象。grants 按对象名列出大写操作，表用逗号分隔的 DML，视图与物化视图只用 SELECT。显式序列按需列 USAGE 或 USAGE,SELECT，标识列隐式序列默认不给权限。增量版本同时核对收窄和新增的授权。framework 列出非空兼容版本，实际起点按原登记依赖检查，待执行和最终业务修订按目标框架检查。兼容性变化须新增修订，不得改写旧声明。框架变更列结构时，先将原结构存入 shape.json 的 frameworkRevisions 下各受影响的旧版本键，再更新 framework。旧数据存在保留号冲突时须经 DBA 审核处置，禁止自动修复。先在派生测试库演练，再随下一版交付。框架更新不得覆盖已有业务计划和修订。空业务流不创建虚假历史。
