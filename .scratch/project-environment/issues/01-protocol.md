Status: ready-for-agent
Blocked by: None

# 01 单账号登记协议

## What to build

空库按 LF 参考 SQL 登记，目录与 shape 一致，双向追加样例和拒绝样例可复用，旧修订不变。

## Acceptance criteria

覆盖 A2、A3、R2-3。

- [ ] 空库按 LF 参考 SQL 登记，目录与 shape 一致，双向追加样例和拒绝样例可复用，旧修订不变。
- [ ] 在专库对照真实目录、三个函数体和约束，重复登录域、错误历史和陌生登录均拒绝。

## Comments

离线执行 python -B .scratch/project-environment/check_contract.py PublicContract.test_protocol，先复现 v1 与 CRLF，再通过两后端独立副本、预期结构及 Git LF 校验。专库目录、函数、约束和双向追加待验。
