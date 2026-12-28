Status: ready-for-agent
Blocked by: 01 限定 PostgreSQL 变更例外、03 Python 3.13 与本机配置

# 06: Python 应用域检查与拒绝

**What to build:** 相同入口从实际运行配置核对 PostgreSQL 的 app 域与整库归属。

- [ ] 覆盖空库、扩展、同项目追加、克隆、残缺历史和未知模式，均核对无写入。
- [ ] Oracle 只走原 DBA 路径。
- [ ] 共享 DDL 已定版，模板自包含相同协议，能核对角色和受管对象。
- [ ] 完成入口验证、自审、评审复验与文档同步，区分静态和真实运行证据。

## Comments

2026-12-29 复现并修复 Python 对额外登记表未拒绝的问题。另一个空库新增业务列后，db-validate 与 db-prepare 同样阻塞，原库正常复验，最终 index 包逐文件对照及 production 异址同库交接复测通过。

2026-12-28 平台批准拆分。共享 DDL 与目录清单随包复制，受控命令只读主库。Windows 隔离副本 Ruff 通过，真实专库 db-inspect 从失败到成功，db-validate 对空库返回 1，前后对象为 0。自审核对 schema、角色映射和归属拒绝条件。其他组合、故障路径和 Oracle 运行待验。
