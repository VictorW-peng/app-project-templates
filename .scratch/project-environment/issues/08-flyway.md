Status: ready-for-agent
Blocked by: 01 单账号登记协议、06 Java 应用配置与连接

# 08 Java 核准与 Flyway

## What to build

核准目标、检查写回条件、验证同库与历史、单账号追加和恢复，首管与冷启动独立复验。

## Acceptance criteria

覆盖 A2、A3、A6、R2-1 至 R2-3。

- [ ] 核准目标、检查写回条件、验证同库与历史、单账号追加和恢复，首管与冷启动独立复验。
- [ ] 在专库验证内网核准、未绑定只读零写、恢复、已绑定只读重启、Flyway 历史、并发和首管。

## Comments

Windows 运行 service.ps1 clean、service.ps1 build local，随后 check_database.py 通过 app_java、app_autoj、app_presetj 三个 PG17.12 专库。覆盖未绑定只读拒绝后空库复查、Flyway 首迁、首管幂等、恢复绑定、已绑定只读双进程 auto、validate、disabled、路由和标识错误。未模拟真实断电与 Linux 只读挂载。
