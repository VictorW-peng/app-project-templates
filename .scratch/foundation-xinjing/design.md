# 芯境接入的最小应用契约

依据[平台首跳规则](../../../docs/platform/contracts/application-identity.md#芯境网页入口)。平台已确认下列最小接口。芯境只提供链接首跳身份，不依赖 OA 查询、内嵌、全局退出、实时通知或额外姓名字段。

## 从点击到落地

1. **直达后端。** 新标签导航 `GET <base>api/xinjing/entry`（`xinjingEntry`）。代理剥离站点前缀，后端从已配置的 Cookie Path 去掉末尾 `api` 得到站点基址，不信请求提供的回跳地址。只为该精确 GET 开放匿名首跳，不放宽[四项认证](../../standards/auth-contract.md)及管理写请求。拒绝 Bearer、重复应用 Cookie、明确的预取或子资源请求。仅接一个完整非空 `xj_token`，最多 8192 字符。忽略明文 `user/dept`。由首个代理到应用访问日志、异常、指标和跟踪均排除查询串、完整 URL、凭据和原始声明。覆盖含合法上限票据的整条请求行。 代理与后端分别检查 8192 字符边界，确保请求行、常规头和已有 Cookie 可以同时通过。配置需要时分配至少 16 KiB 缓冲，应用仍独立拒绝超长值。
2. **先验再查。** 使用部署绑定的本应用公钥本地验签，限定 `alg=RS256`、`typ=xj-app+jwt`、预期 `kid`、`iss=xinjing`，非空 `sub/jti`，核验 `iat ≤ 当前时间 < exp`，`aud` 和 `resource_code` 分别匹配受信配置。不从请求选应用、环境、公钥或权限。只按验签后的 `iss + sub` 查关联，旧 Cookie 不参与身份判定。应用模板对芯境 `sub` 采用 1024 个 UTF-8 字节的存储上限，拒绝空值、NUL 和首尾空白。首跳、预关联及首管初始化保留原值，不截断或修剪。核对已有待授权记录时使用 `expected_sub` 精确比较，不符返回 409。该上限适用于模板，目的是让 PostgreSQL 和 Oracle 都能保存并索引主体。芯境实际发放的主体范围须在接入时核对。
3. **获准。** 复用现有网页登录签发路径。先复核启用、成员版本与准入，再撤销请求实际携带的旧网页登录并审计，按同一成员 ID 签发独立新登录。旧次撤销失败不得换人，签发失败不复活已撤销登录。只写原应用的 HttpOnly Cookie，`303` 到固定 `<base>app#xj-entered`。宿主移除标记、通知其他标签复核，当前页 `me` 成功才显示内容。标记没有认证作用。Agent 仍按[原登录](../../standards/agent-access-v1.md)复核。
4. **未获准。** `303` 到 `<base>login` 加固定片段。已登记用 `#xj-pending`，无准入用 `#xj-denied`，关联成员停用用 `#xj-disabled`，票据错误、入口关闭或核验异常用 `#xj-error`。全部跳转和落地使用 `Cache-Control: no-store`、`Referrer-Policy: no-referrer`，地址不含查询、主体、凭据或任意回传值。未接模式不挂首跳。接入时网关对该精确入口的上游故障也转到干净错误页，不将原请求回退给 SPA。

**与演示的差别。** 采用[简报 XJ-1](ui-brief.md)的独立无会话结果卡。新标签在启动恢复逻辑前进入隔离状态，刷新仍按固定片段显示，不挂载常规守卫、`me`、业务、助手或自动重验监听。只提供重新从芯境打开的提示及明确开放的本地表单，显式登录成功后才恢复常规流程。尚未获准换人时，无效、待授权、拒绝等请求不清 Cookie、不撤旧登录、不广播退出。旧标签继续按自身登录工作。结果卡只显示状态和下一步，主体摘要留在获授权的成员页，避免为展示摘要另传身份或设置共享结果 Cookie。 失败卡不提供跳回常规登录页的操作。隔离状态允许显式提交开放的本地登录，提交成功前持续遮挡。旧登录撤销后新签发失败也进入隔离页，已撤销的原登录不能复活。

## 一份关联记录，两项管理操作

应用和环境内保存 `id, issuer, subject, first_seen_at, member_id?`。对 `(issuer,subject)` 和非空 `member_id` 分别唯一。`member_id` 为空即待授权，关联后永远优先检查原成员，停用、删除或失去准入时拒绝，撤掉业务角色不重授。关联、成员、角色与成功审计同事务，锁定并重查目标，冲突不覆盖。拒绝另记请求号、动作、操作者、内部记录或成员 ID、结果和时间，不记录完整主体。

未关联才读策略。`pending` 默认唯一登记，`prelinked` 不登记，`base_role` 仅在指定普通角色有效且无管理或通配权限时一次性建号授予。纯芯境成员使用以 `xj-` 开头的唯一内部账号（最长 30 个字符，接入时本地建号禁用此前缀，已有身份按关联记录识别），可用摘要作初始显示名。现有两端口令列非空，存明确的不可验密标记，登录和改密先拒绝该标记，不能生成默认密码。已有成员关联不改密码、授权或所有权。首管仅由部署方预关联指定成员或显式允许指定本地管理员。

复用[成员分页、角色选项、业务响应和目标保护](../foundation-local/design.md)。两项均为 `/api/admin/xinjing/identities`，仅接入时启用，按当前权限逐项核验。

| 操作 | 请求与响应 |
| --- | --- |
| GET `xinjingIdentities` · `system:user:list` | 默认按 `pageNum/pageSize` 列待授权，`rows,total`，行 `{id,subject_hint,first_seen_at}`，时间为 UTC ISO 8601。传 `member_ids`（重复键，最多 100 个不重复正整数）则只补当前可见成员的来源，行 `{member_id,source,subject_hint?}`，`source=local/xinjing/both` 表示关联方式，不代表允许密码登录。 |
| POST `linkXinjingIdentity` · 开通或关联 | 身份二选一，`pending_id` 加人工核验的 `expected_sub`，或管理员核实的预关联 `sub`（issuer 固定）。目标二选一，`{display_name,role_ids}` 开通需 `system:user:add`，`{member_id}` 关联需 `system:user:edit`。新建至少一个普通角色。关联仅限本人以外、可管理、启用且未关联的本地成员，不允许通过关联取得管理身份。成功 `200 data=Member`，冲突 `409`。 |

例 `{"pending_id":17,"expected_sub":"example-sub-17","display_name":"韩梅","role_ids":[8]}` 或 `{"pending_id":18,"expected_sub":"example-sub-18","member_id":42}`。拒绝混填、额外字段、密码或外部管理标记。网页 POST 沿用来源和浏览器标记。待授权列表只显示脱敏摘要。管理员从受控来源核实完整主体，手工确认，不按摘要或同名匹配。事务内锁定记录，精确核对 `expected_sub`。不符时返回 409，任何成员、绑定或授权均不变。也支持 `sub` 与 `member_id` 直接预关联已有普通成员。仅芯境账号显示来源标记。基础 OpenAPI 保持 12 路径 14 操作，另导出选配范围 `xinjing` 两路径三操作（首跳 303、管理 GET/POST），React 不生成首跳调用。测试只用本地模拟密钥和声明，公共样例不含可用票据。

## 配置与跨仓交接

- **统一配置**　部署清单固定 `AUTH_LOGIN_MODE=local|xinjing`，未选保留 local。选中后显式配置 `XJ_ENTRY_ENABLED`、`XJ_PUBLIC_KEY_FILE`、`XJ_KID`、`XJ_AUDIENCE`、`XJ_RESOURCE_CODE`、`XJ_FIRST_VISIT=pending|prelinked|base_role`、按需 `XJ_BASE_ROLE_KEY`。启用缺核验配置则拒启，不从缺失项推断 local。主动关闭入口不改变本地限制。接入后 local 环境保留本地账号，test、production 仅 `XJ_LOCAL_MEMBER_IDS` 指定且有本地口令者可用，默认空。网页和 Bearer 登录同限。 Python 与轻量模块须读取这里列出的扁平环境键，不能被默认的分组配置忽略。
- **初始化器**　沿用 `wiring.application` 的唯一会话方和站点基址，向该服务下发同名配置。React 仅从原 runtime-config 读取 `auth.loginMode`、`auth.localLoginEnabled` 展示提示，名单和公钥路径不下发。选装缺项、代理目标不符、没有首管通道均不能报就绪。外部 `/tools/api` 仍使用该 Cookie Path。
- **轻量**　按[轻量设计](../../../agent-service-template/.scratch/foundation-light/design.md)在同进程应用路由实现相同行为，用 `light_app` 业务迁移和既有登录表，单独开放首跳，不经过受保护的 `/api/agent/*`，不引入新服务。独立 Java/Python 组合仍由后端处理。所有组合均不得向助手、工具或模型传入口票据。
