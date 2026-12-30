Status: done
Blocked by: None

# 01 单账号登记协议

## What to build

空库按 LF 参考 SQL 登记，目录与 shape 一致，双向追加样例和拒绝样例可复用，旧修订不变。

## Acceptance criteria

覆盖 A2、A3、R2-3。

- [x] 专库按参考协议登记，同库两种追加顺序及约束漂移拒绝已有记录。见[本机开发验收](../verification.md#本机开发验收)。

### 原计划的验证范围

- 空库按 LF 参考 SQL 登记，目录与 shape 一致，双向追加样例和拒绝样例可复用，旧修订不变。
- 在专库对照真实目录、三个函数体和约束，重复登录域、错误历史和陌生登录均拒绝。

## Comments

离线执行 python -B .scratch/project-environment/check_contract.py PublicContract.test_protocol，先复现 v1 与 CRLF，再通过两后端独立副本、预期结构及 Git LF 校验。专库目录、函数、约束和双向追加待验。

Windows 下在获准的 app_proto 隔离库运行 check_protocol.py。PostgreSQL 17 实测四种顺序均通过，50 项目录、四表列、三个 invoker 函数正文一致，版本 1、登录域冲突、未知服务、错误历史表及非法 ready 状态均被拒绝。每次回滚，最终复核零用户对象。仅为协议调用，真实服务组合仍待验。

复查增加受审核目录定义比对。check_protocol.py 四种顺序全部通过，保留同名却改变约束表达式时，reviewed.sql 能识别并拒绝。v1 参考脚本与 Flyway、Alembic 已发布修订均未修改。
