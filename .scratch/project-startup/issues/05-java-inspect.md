Status: ready-for-agent
Blocked by: 01 限定 PostgreSQL 变更例外、02 Java 本机配置与缓存选择

# 05: Java 主库检查与拒绝

**What to build:** 从 db-inspect、db-validate 读取实际 PostgreSQL 主库、目标、归属和模式。

- [ ] 覆盖空库待确认、旧库、扩展、未知域、错误目标和只读校验零写。
- [ ] 验证动态路由、Oracle 与 Druid Wall 不受影响。
- [ ] 共享 DDL 已定版，模板自包含相同协议，能核对角色和受管对象。
- [ ] 完成入口验证、自审、评审复验与文档同步，区分静态和真实运行证据。

## Comments

2026-12-28 平台批准拆分。共享 DDL 已自包含。Windows 隔离副本 service.ps1 build local 通过，真实专库经 db-inspect 从失败到成功，db-validate 对空库返回 1，两次前后对象均 0。自审主库直接连接且不启动 Spring。缺历史和冲突矩阵、代理及 Oracle 隔离随迁移工单复验。

2026-12-29 复现并修复 Java 对业务列漂移未拒绝的问题。另一个空库新增未知登记表后，db-validate 与 db-prepare 同样阻塞，原库正常复验，构建 JAR 审阅比对与 production 异址同库交接复测通过。
