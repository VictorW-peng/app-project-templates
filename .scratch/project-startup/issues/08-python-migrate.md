Status: ready-for-agent
Blocked by: 06 Python 应用域检查与拒绝

# 08: Python 专库首次迁移

**What to build:** db-prepare 从确认的专库经库锁复核、登记并用 Alembic 完成 app、系统授权、会话、芯境、助手定义及实际示例依赖。

- [ ] 首管待开通阻止 Web。
- [ ] 并发和中断仅处理获准未完成步骤，未知分支失败，禁止自动 stamp。
- [ ] 按设计验证成功、拒绝与恢复路径，记录未测项。
- [ ] 完成入口验证、自审、评审复验与文档同步，区分静态和真实运行证据。

## Comments

2026-12-28 Windows 隔离副本，依赖锁新增 Alembic 1.20.1、Mako、MarkupSafe。公开 db-prepare 先失败，实库首迁关系数 0→62，二次 62→62，db-validate 成功。复核 003、88 项清单、三角色、零成员、零助手授权。自审确认同事务迁移，不启动 HTTP。就绪门禁随 10，故障、并发和生产另验。
