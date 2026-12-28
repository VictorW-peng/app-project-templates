Status: ready-for-agent
Blocked by: None

# 02: Java 本机配置与缓存选择

**What to build:** 生成的 Java 项目两端 check 使用同一来源和身份。

- [x] 两个项目名、三个环境无模板库名残留。
- [ ] 新 local 默认 database，Redis 缺密码非零，原缓存选择保持，验证本地密钥不重生、Oracle 可选与容器目标明确。
- [x] 与初始化器 C1 已定版样例兼容，按受管字段生成 startup.json v1。
- [ ] 完成入口验证、自审、评审复验与文档同步，区分静态和真实运行证据。

## Comments

2026-12-28 平台批准拆分。C1 样例已取得。Windows check 先因缺动作失败，后用隔离副本测试数据库默认值、显式 Redis、缺配置和零运行目录写入。初始化器 parse 和 apply_identity 对 quality-hub、work-orders 三环境均通过。已自审生产默认与现有环境保护，完整派生、容器及密钥重跑交联验。

2026-12-29 按平台反馈补 XJ_FIRST_VISIT 声明与 Windows Maven 安装快照。缺安装、修改模块 POM、链接收据均拒绝，check 不改状态。隔离副本真实 install 连续两次和 check 通过。私有覆盖 base_role 缺基础角色阻塞，进程覆盖、已提供角色通过。
