Status: done
Blocked by: 01 单账号登记协议、07 Python 应用配置与连接

# 09 Python 核准与 Alembic

## What to build

核准目标、检查写回条件、验证同库与历史、单账号追加和恢复，首管与冷启动独立复验。

## Acceptance criteria

覆盖 A2、A3、A6、R2-1 至 R2-3。

- [x] PostgreSQL 专库完成 Alembic 初始化、首管开通和本机登录，重复启动复用绑定。见[本机开发验收](../verification.md#本机开发验收)。

### 原计划的验证范围

- 核准目标、检查写回条件、验证同库与历史、单账号追加和恢复，首管与冷启动独立复验。
- 在专库验证内网核准、未绑定只读零写、恢复、已绑定只读重启、Alembic 历史、并发和首管。

## Comments

Windows + PG17.12。check_database.py 通过 app_python、app_autop、app_presetp 专库。空库及预建 app 首迁、首管幂等、未绑定只读文件拒绝、丢失 UUID 后同库重绑、已绑定只读文件双进程 auto 未重写、validate、disabled 和错误路由/版本/标识/预留域拒绝均符合预期。未模拟真实断电及 Linux 只读挂载。
