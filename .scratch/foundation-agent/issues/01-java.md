# J2 · 按原登录授权助手和台账查询

负责 [A1–A5](../spec.md) 的应用端。与 [R2](02-react.md) 并行，先以[三组样例](../design.md)写离线用例。遵循 [Java 规则](../../../java-backend-template/AGENTS.md)、[业务规则](../../../java-backend-template/app-business/AGENTS.md)及[开发指南](../../../java-backend-template/docs/development.md)。

## 文件归属与顺序

1. 平台收口后，J2 将样例及错误向量落到本仓 `standards/agent-access-v1.{md,json}`，从 `standards/auth-contract.md` 链接。Agent、Python 按同一数据验约。其余路径相对 `java-backend-template/`，先按[模板](../../../java-backend-template/docs/designs/template.md)补 `docs/designs/foundation-agent.md`。
2. **R13** 在 `app-system` 的 `AccessManagement.java`、`AccessManagementImpl.java`、`SysRoleMapper.java/.xml` 及 `app-server` 的 `AccessController.java`、`AccessViews.java` 统一权限目录和写入校验。按显式可分配业务项与启用的 DBA 权限记录取交集，返回对应 code、label。开启 Agent 才加入 `business:agent:use`。允许空集和多选，原子替换、逐项审计。拒绝重复、未知、管理、通配和内置角色变更。禁止自动向已有角色授权。
3. 在 `app-core` 的 `SecurityConfig`、`JwtAuthenticationTokenFilter`、`Credential`、`TokenService` 增加专用服务校验和按引用复核。精确匹配内部路径和 POST，先验服务，再分流用户凭据或原登录引用，禁止匿名放行。`app-server` 的 `web/controller/internal/` 负责 resolve、decide，`application.yml` 与受跟踪环境模板声明开关和注入项。`SwaggerConfig` 排除内部接口。
4. `app-business` 的 `com/app/business/example/` 新增内部查询 Controller、请求与响应类型，复用 `ExampleService`，由 `ExampleAssembler` 投影。业务层通过 `app-common` 的窄接口调用复核，不依赖 core/server。注册精确工具来源和范围，decide 不取数，查询自身再验服务身份、两权与原登录。沿用 `AccessAudit` 记录最小审计。
5. `docs/database/` 提供新建种子和已装配项目的独立增量、回退说明，交 DBA 审核，不自动执行。更新 `docs/api.md`、`docs/STATUS.md`。关闭开关时，普通项目不要求服务密钥、不显示助手项。

## 验收与依赖

- [x] 扩展 `TokenServiceTest`、`SessionSecurityTest`，新增 `AgentAccessContractTest`。用 MockMvc、模拟缓存和成员目录、受控时钟验证 Cookie GET/SSE、受保护写入、Bearer、重复或混用、错误服务身份和跨应用环境。仅凭引用、仅服务密钥或成员不符均失败。
- [x] 记录 A/B 的成员相同而引用不同。首次 resolve 后丢弃用户凭据，断言后续请求无 Cookie/Bearer，缓存命中各自原键。覆盖到期前一秒和到期点、退出 A、重登 C、停用再启用、撤单权及依赖异常。不能改查 B/C 或延长 TTL。
- [x] 扩展 `AccessManagementTest`、`AccessPersistenceTest`、`ExampleControllerTest`。测四种授权组合、拒绝整批越权、事务回滚、授权后取数前撤权、替换数据、空集及审计脱敏。拒绝时断言未调用台账服务。
- [x] 按 [Windows 指南](../../../java-backend-template/scripts/windows/README.md)在工程根执行 `./service.ps1 verify`。`SystemOpenApiTest` 加载内部控制器后仍导出 12 路径、14 操作，`app-server/target/openapi/system.json` 交 R2 比对，不改四项认证。
- [ ] 平台与 Agent 确认方法、来源三元组、错误映射和服务配置后联验。真实 PG、代理及确定性模型的跨仓结果单列，离线通过不能替代。

## 实施与离线自验 · 2026-12-27

在内嵌子模块 main 保留首批和并行改动。先固化[三组样例、四类目标和六个错误](../../../standards/agent-access-v1.json)，写[设计](../../../java-backend-template/docs/designs/foundation-agent.md)及红测，再实现。配置默认关闭，服务仅接受绑定的显式 AGENT_ID。关闭时无需服务令牌，助手不在可选权限目录中。开启时还须有启用的 DBA 功能权限行。新建种子和[独立增量](../../../java-backend-template/docs/database/postgresql-agent-permission.template.sql)均仅增加 1048，不关联角色。未执行 SQL。

### 验证记录

Windows PowerShell 7.6.11，JDK 17.0.12，Maven 3.9.9。在 Java 工程根执行以下命令。

```powershell
$env:MAVEN_ARGS='--offline --settings .mvn/maven-settings.xml -Dtest=AgentAccessContractTest,SessionSecurityTest,AccessManagementTest,AccessPersistenceTest,SystemOpenApiTest,TokenServiceTest,ExampleControllerTest -Dsurefire.failIfNoSpecifiedTests=false'
./service.ps1 verify
$env:MAVEN_ARGS='--offline --settings .mvn/maven-settings.xml'
./service.ps1 verify
```

- 首次定向运行 app-server 共 43 项、7 项失败。普通项目内部路径返回 401，缺服务鉴别未给出 service_denied，旧鉴权按内部 POST 误判原登录，缺少 1048 种子。实现后修正目录测试中 Mockito 缺行默认返回 0 与 MyBatis 返回 null 的差异。补充边界红测复现重复 Origin 被放行和非 JSON 请求套用公开错误正文，两处已修复。
- 最终完整运行 BUILD SUCCESS，Windows 生命周期与清理 21 项通过，Maven 109 项中 103 项通过、0 失败、0 错误，跳过真实 PostgreSQL 缓存 4 项和 Redis 2 项。内部契约 6 项、角色管理 13 项及前述回归均通过。MyBatis 映射与 Druid PostgreSQL 检查未连接数据库。
- MockMvc 中同一成员的 A、B 登录引用不同，A 退出后重登 C 不接管 A，B 仍可用。按原键回查，版本撤销后即使成员重新启用也不复活，259199 秒通过，259200 秒拒绝。首次验证两条用户凭据渠道，后续请求带任一用户凭据均拒绝。覆盖跨应用环境、单权撤回、派发后换登录、缓存与成员目录异常。拒绝时未调用台账服务。
- 权限白名单与启用菜单取交集，验证四种组合、整批拒绝、两权写入遇审计失败回滚。审计动作 agent:resolve、agent:decide、agent:tooling/in-use，使用原请求 ID 和应用标识，附可得的 run_id、invocation_id，不写凭据、引用或业务数据。结构化状态投影覆盖替换夹具、成功空集，只有 id 和 name。
- 加载内部控制器的真实 Springdoc 导出保留在 `java-backend-template/app-server/target/openapi/system.json`，12 路径 14 操作，四项认证未变，无内部路径、服务头和引用。按 JSON 比较与 React 快照一致。重复导出字节相同时不改写。派生时随认证契约复制 v1 文档及 JSON，并按派生身份重导。
- 子模块根 `python -B -m unittest discover standards/tests -v` 4 项通过，`git -c core.safecrlf=false diff --check -- java-backend-template standards` 通过。逐项比对已审 JSON、三套默认关闭配置、SQL 增量和种子及受影响文档链接通过。

### 交给平台

真实 PG、代理隔离、SSE 与模型跨仓联验、初始化派生、Linux 和镜像未测。平台需按应用与环境独立注入鉴别令牌，并对齐 AGENT_BRIDGE_APP_ID、AGENT_ID、APP_ENV 和实际 Cookie 名。由 DBA 审核执行对应输入并由管理员按需授权。

### J04 · 派生目录下定位共享样例 · 2026-12-27

- 按[联合评审 J04](../review.md)修复测试路径。模板从 `java-backend-template/app-server` 定位仓库根。派生项目读取后端 `application.json` 的 `project_dir`，校验与实际目录匹配后只回到声明的项目根。统一读 `standards/agent-access-v1.json`，缺失时直接报告该文件路径，不跳过或搜索外层副本。
- Windows 离线定向红测先保留原定位逻辑，`AgentAccessContractPathTest` 6 项中 4 项失败，覆盖默认与自定义服务目录、独立项目定位和误用父目录样例。修复后在 Java 根执行以下命令，Windows 控制契约 21 项通过，Maven 路径 7 项及原协议 6 项全部通过，无跳过。

```powershell
$env:MAVEN_ARGS='--offline --settings .mvn/maven-settings.xml -Dtest=AgentAccessContractPathTest,AgentAccessContractTest -Dsurefire.failIfNoSpecifiedTests=false'
./service.ps1 verify
```

- 路径回归用 JUnit 临时目录模拟模板、独立项目、`backend`、`services/backend`、`custom/servers/backend`、错误清单及缺失样例。原协议测试读取本仓真实公开样例。未改业务代码、公共样例或平台派生副本。实际组合和全量验证由平台执行。
