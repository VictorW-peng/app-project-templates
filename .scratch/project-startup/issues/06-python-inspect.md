Status: ready-for-agent
Blocked by: 01 限定 PostgreSQL 变更例外、03 Python 3.13 与本机配置

# 06: Python 应用域检查与拒绝

**What to build:** 相同入口从实际运行配置核对 PostgreSQL 的 app 域与整库归属。

- [ ] 覆盖空库、扩展、同项目追加、克隆、残缺历史和未知模式，均核对无写入。
- [ ] Oracle 只走原 DBA 路径。
- [ ] 共享 DDL 已定版，模板自包含相同协议，能核对角色和受管对象。
- [ ] 完成入口验证、自审、评审复验与文档同步，区分静态和真实运行证据。

## Comments

2026-12-28 平台批准拆分。共享 DDL 定版后接入。
