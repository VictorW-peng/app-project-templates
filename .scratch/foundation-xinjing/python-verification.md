# XJ-P · Python 选配验证

2026-12-27，平台内嵌模板 main，见[工单](issues/02-python.md)与[配置及首管](../../python-backend-template/docs/guide.md#按需接入芯境)。只使用 Python 工程自身的 Windows 环境、离线缓存、临时生成的 RSA 密钥、TestClient、UTC 可控时钟和事务替身。未使用真实服务、数据库、芯境、公钥或私有配置。

## 复现

从 `python-backend-template` 根运行。输出路径替换为本次独立临时目录中的不同文件。导出用固定的无连接配置，不读取部署公钥。

```powershell
$env:UV_OFFLINE = 'true'
.\service.ps1 install
.\.venv-windows\Scripts\python.exe -m pytest tests/integration/test_xinjing.py tests/integration/test_auth_api.py tests/unit/test_system_database.py tests/unit/test_openapi_export.py -q
.\service.ps1 verify
.\.venv-windows\Scripts\python.exe scripts/export_openapi.py --scope application --output <基础文件>
.\.venv-windows\Scripts\python.exe scripts/export_openapi.py --scope xinjing --output <选配文件>
```

- 先测再改。配置未拒绝缺项、导出不识别新 scope、首跳 404 均已复现。离线全量解析因缓存缺原锁的 oracledb 元数据受阻，使用同源 uv 离线解析新增 PyJWT[crypto]，保留原锁的所有版本。工程脚本通过锁与声明检查、导出带哈希的依赖并离线安装，仅新增 PyJWT 2.15.1，沿用已锁定的 cryptography。
- 选配独立导出 `/xinjing/entry` GET 和 `/admin/xinjing/identities` GET/POST，公开基址 `/api`。对照 Java 首轮导出，三项 operationId、响应状态集合一致。与 React 首轮快照的两项管理操作及九个共用模型的字段、必填项一致。Python 裁掉未引用的 AuthError，303 明列 Location、Set-Cookie、Cache-Control、Referrer-Policy。按 J03，空页适用 anyOf，身份和目标两组 oneOf 都显式排除对侧的任一字段。首轮 Java 和 React 快照仍为 oneOf 分页，复审后以各端重导出为准。
- 首轮测试发现 member_ids 在可空数组上生成 maxLength，已改为数组 minItems、maxItems、uniqueItems。J01–J03 定向复测含导出、双库 SQL 与首跳 19 项通过。数据库验证只编译语句并检查锁、约束、保存点和事务边界，未运行 DDL。

- 2026-12-27 Windows 原生 verify 返回 0。控制器 21 项、锁检查、Ruff、pytest 167 项及模板 7 项通过，跳过 18 项 Linux 脚本和发布测试。控制器使用脚本自带的临时替身，已停止。本次临时目录已清理，工程环境保留。
- 交付前再次核对复审后的 Java 导出，分页已同为 anyOf，主体与目标互斥条件一致。9 个共用模型和三个操作的状态集合仍一致。React 管理快照的同步由前端与平台负责。

## P01、P02 复审回归

2026-12-27 在工程根运行 `.\.venv-windows\Scripts\python.exe -m pytest tests/integration/test_xinjing.py tests/unit/test_openapi_export.py -q`，19 项通过。补入 4001 字节主体、内部空格和预关联导出字符上界断言后，`.\service.ps1 verify` 返回 0，控制器 21 项、锁检查、Ruff、pytest 172 项及模板 7 项通过，跳过 18 项 Linux 专项。基础 12 路径 14 操作，选配 2 路径 3 操作。未接实库和真实芯境。

- P01 修改前用 TestClient 复现待授权 100 选不存在的成员 987、开通 101 时关联审计失败、开通 101 时授权审计失败。三个结果为 409、500、500，独立拒绝审计目标均误记为候选成员，依次为 987、101、101。修正后这三次只记 100，直接预关联同序失败的目标均为空。事务回滚后身份、成员和角色关系不变，成功审计未残留，拒绝记录请求号与响应一致。
- 100 号待授权关联 101 号既有成员时，成功审计目标 101，详情仅含内部身份号。重复确认仍追溯至 100，另一条 102 号记录抢占已关联成员时追溯至 102。原关联未被覆盖。
- P02 修改前 1025 字节多字节主体首跳落到 pending，预关联返回 200，导出无字节边界。修正后 1024 字节的多字节主体含内部空格仍完整保存，超一字节、首尾空白、NUL 和空值在首跳落到 error，预关联返回 400，均无业务写入。核对既有待授权时多一个字符或首尾添加空白的 `expected_sub` 均为 409，精确原文才成功。
- `LinkIdentity.sub` 的说明和 `x-max-utf8-bytes` 标明本地存储上限，服务端按编码后真实字节数判断。对 `expected_sub` 不应用新存储上限。完整票据独立按 8192 字符判断，测试用非身份字段补齐。DBA 首管同限，见[数据库说明](../../python-backend-template/docs/database/README.md#芯境选配)。未更改库结构、已有数据、依赖或基础导出。

## P01 首跳自动开通

2026-12-27 第二轮只复测 Python 首跳与相关审计。使用 TestClient、事务替身和临时签名，让身份编号 101 与成员编号 100 不同。

- 修改前在工程根执行 `.\.venv-windows\Scripts\python.exe -m pytest tests/integration/test_xinjing.py -k base_role_audit -q`，3 项失败、5 项通过。全新主体遇基础角色不存在、`xinjingCreate` 或 `createMember` 成功审计写入失败，身份行均已回滚，但独立拒绝审计仍指向 101。
- 修正后上述三种失败均只留下 1 条 `xinjingEntry` 拒绝审计。新登记回滚时目标为空，原待授权记录仍为 101。角色不存在返回 `#xj-denied`，审计写入失败返回 `#xj-error`。身份、成员、授权和登录均无部分写入。审计请求号与响应一致，不带完整主体、票据、原始令牌标识或异常信息。两种成功情形的开通、授权、进入审计均记录成员 100。
- Windows 定向执行 `.\.venv-windows\Scripts\python.exe -m pytest tests/integration/test_xinjing.py -q`，24 项通过，其中新增 8 项。对 `src/app/system/xinjing.py` 和 `tests/integration/test_xinjing.py` 的 Ruff 检查通过。按本轮范围未重跑全量 verify，未接真实数据库或芯境。

## 可供轻量组合复用的行为样例

实测指定定向命令通过 57 项。两份导出分别为基础 12 路径、14 操作、26 个模型及选配 2 路径、3 操作、9 个模型。按导出的 required 与 not 条件遍历 6 个输入字段的 64 种组合，恰好放行 4 种。身份选 `sub` 或 `pending_id + expected_sub`，目标选 `member_id` 或 `display_name + role_ids`。空页返回 `rows=[]` 和 `total=0`。

以 [TestClient 用例](../../python-backend-template/tests/integration/test_xinjing.py)的模拟输入和响应为准。不要共享密钥、会话、应用服务或数据库连接。

| 场景 | 预期 |
| --- | --- |
| X1–X2 | 重复首访 `test-subject-1234`，仅一条 `****1234`。用同尾号 `other-1234` 核对返回 409，独立拒绝审计只含已锁定的待授权编号、操作者和请求等元数据。不存在的编号不记作已核实目标。正确确认并发仅一次 200，重复 409，成功审计失败时无半成品。关联同名成员只改变核实的那一位的来源，保留 ID、口令与授权。 |
| X3–X4 | 先进入甲，再用乙首跳。获准前的待授权、无准入、停用、验签错误和撤销失败均不改旧 Cookie。获准后撤销甲的原次，另一设备有效，助手按旧引用复核失败。新签发失败也不复活甲。已建登录不随首跳票据到期，撤空角色后不回补。 |
| X5–X6 | prelinked 不登记，base_role 缺角色、管理或通配权限都到 `#xj-denied`。验签错误、重复参数、明确预取和歧义 Cookie 到 `#xj-error`。带旧 Cookie 的 8192 字符有效票据通过，8193 字符拒绝。未接三环境无新路由，关闭入口不放开受限密码登录。 |

## 平台另验

- [ ] 按[独立双库增量](../../python-backend-template/docs/database/README.md#芯境选配)准备受控首管，验证真实事务竞争、保存点、索引、回滚及授权。PostgreSQL 使用独立空库固定 app schema，Oracle 单独验证。本次的并发替身使用事务互斥，不能替代实库并发。
- [ ] 派生工程重导出并重生成前端管理类型，根路径与 /tools/ 新标签、隔离、跨标签和浏览器 Cookie 由平台联验。Linux、镜像、网关、源头日志、真实芯境均未测。当前锁定的 h11 默认缓冲为 16 KiB，需在目标链路实测上限请求行和常规头。
