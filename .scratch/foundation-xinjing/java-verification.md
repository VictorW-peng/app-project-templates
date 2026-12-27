# XJ-J · Java 验证记录

2026-12-27，平台内嵌应用模板 main 工作树。范围为 Java 工程、[工单](issues/01-java.md)和本记录。保留 J04 目录回归和原有助手回退说明。只使用本机 Maven 缓存、临时生成的测试密钥、内存会话、模拟目录和 MockMvc。未启动常驻服务或连接真实数据库、模型和芯境。

## 可交接的接口

- 真实 Springdoc 由 SystemOpenApiTest 加载控制器导出。基础 `java-backend-template/app-server/target/openapi/system.json` 仍为 12 路径、14 操作，四项认证保持不变。选配 `java-backend-template/app-server/target/openapi/xinjing.json` 为两路径、三操作。React 只生成管理 GET xinjingIdentities、POST linkXinjingIdentity，xinjingEntry 仅用于首跳导航。
- `/tools/api` 的 Cookie Path 对应 `/tools/app#xj-entered` 或 `/tools/login#xj-{pending,denied,disabled,error}`。首跳先核验本应用公钥、算法与声明，再查关联，许可后调用 TokenService.issue、confirm。旧次撤销和新次确认走原审计。原票据、查询值不进入响应及应用日志。
- GET 默认返回待授权，传 member_ids 重复键时补来源。POST 按 pending_id 与 expected_sub 或预关联 sub 核实主体，目标为 display_name 和 role_ids 或 member_id。错误的完整主体、已被关联的成员、重复确认返回 409。拒绝管理、本人、已停用目标。已有绑定保留成员编号和授权，不按显示名匹配。
- [新库和增量说明](../../java-backend-template/docs/database/README.md#芯境身份与首管)给出唯一约束、首管和回退方式。身份登记和自动开通的审计操作者 0 表示系统动作，人工处理用实际成员 ID。进入日志与操作审计不保留完整主体。管理拒绝只记录动作、请求、已知操作者和结果。配置取值见[接口说明](../../java-backend-template/docs/api.md#可选芯境入口与成员关联)。

## Windows 证据

在 java-backend-template 中执行。每次先通过 Windows 生命周期及清理控制 21 项，再按对应范围执行 Maven。

```powershell
$env:MAVEN_ARGS='--offline --settings .mvn/maven-settings.xml -Dtest=XinjingEntryTest,SystemOpenApiTest -Dsurefire.failIfNoSpecifiedTests=false'
./service.ps1 verify
$env:MAVEN_ARGS='--offline --settings .mvn/maven-settings.xml -Dtest=XinjingEntryTest,SystemOpenApiTest,SessionSecurityTest,AuthControllerContractTest -Dsurefire.failIfNoSpecifiedTests=false'
./service.ps1 verify
$env:MAVEN_ARGS='--offline --settings .mvn/maven-settings.xml -Dtest=AccessManagementTest,AccessPersistenceTest,TokenServiceTest -Dsurefire.failIfNoSpecifiedTests=false'
./service.ps1 verify
$env:MAVEN_ARGS='--offline --settings .mvn/maven-settings.xml'
./service.ps1 verify
```

1. 先写 MockMvc 首跳与独立导出测试。首轮测试编译暴露 JJWT 与 java.time 同名 Clock，限定导入后，安全配置未放开精确 GET 时，无效票据携带旧 Cookie 应 303 实得 401。两组导出通过。
2. 接通分流后的首次 Web 回归 34 项通过。覆盖签名或声明错误、预取、重复与混用凭据、未获准不撤旧、同账号多次登录隔离、换人成功、撤销与签发失败、本地登录和改密限制、管理授权及公开契约。
3. 补充回归发现确认阶段隐式依赖 HTTP 请求。改为入口显式传入 IP 后 TokenServiceTest 通过。角色替身引用了另一位成员，复核后改成目标的真实测试编号。离线 MyBatis 映射与 Druid PostgreSQL 检查通过，未执行 SQL。
4. 独立比对三套环境的九个配置项、Compose 与 application.yml 绑定、新库表数及改动文档链接。基础导出与 React 原快照按 JSON 比较一致，未改 React。
5. 完整离线 `./service.ps1 verify` 于 03:00:09 返回 BUILD SUCCESS。Windows 控制契约 21 项全部通过。Maven 135 项中 129 项通过，0 失败、0 错误，跳过 PostgreSQL 缓存 4 项及 Redis 2 项。包含 J04 路径回归 7 项、会话 8 项、现有鉴权 20 项、成员管理 19 项、持久化 8 项、芯境 8 项和 Springdoc 2 项。根路径与 /tools/ 使用临时签名票据，8192 字符通过、8193 字符拒绝，捕获的应用日志及测试报告无原始主体、查询串或明文干扰项。真实导出与已交给前端的文件相同。

6. 完整验证后仅补测试，运行 `$env:MAVEN_ARGS='--offline --settings .mvn/maven-settings.xml -Dtest=AccessManagementTest,XinjingEntryTest -Dsurefire.failIfNoSpecifiedTests=false'` 后执行 `./service.ps1 verify`。成员管理 21 项及芯境 8 项全部通过，无跳过。两名管理员使用双线程和同一个未绑定快照，模拟条件更新仅一人取得成功，另一人收到 409，成功审计只有一次。另验来源脱敏、成员编号去重、HTTP 409 及按 sub 开通。Java 范围 `git diff --check` 通过。

## 平台联验

待平台验证真实 PostgreSQL 并发、约束、回滚及审计落库。管理员竞争使用顺序锁快照和双线程条件更新替身，未测试实库锁等待。部署需核验受信环境配置、首管通道、公钥只读挂载、代理缓冲与脱敏、跨站 Cookie、结果页隔离、实际派生项目与公司票据。未做 Linux、镜像、真实模型或入口发布验证。

## 2026-12-27 · Java 首轮修复复验

范围为[联合评审](review.md) J01–J06。只用本机临时签名密钥、内存请求、时钟、缓存与持久化替身。未改 SQL、依赖、公共契约、前端或环境私有值。

```powershell
$env:MAVEN_ARGS='--offline --settings .mvn/maven-settings.xml -Dtest=AccessManagementTest,SystemOpenApiTest,XinjingEntryTest -Dsurefire.failIfNoSpecifiedTests=false'
./service.ps1 verify
```

定向先红后绿。第一次 Maven 36 项中 4 项失败。合法主体被误导向 #xj-error，错配审计的目标为 null，空页缺少可用的 anyOf 分支，预关联首尾空白进入登记路径得到 409。修复后同一命令 36 项全过，Windows 控制契约 21 项通过。

- J01 只在准入事务回滚后将 FORBIDDEN 解释为拒绝。失效基础角色和管理授权均触发 rollback，无建号和绑定，导航到 #xj-denied。存储故障仍到 #xj-error，旧登录可继续使用。
- J02 锁定后错配返回 409，从服务端已查到的记录取内部编号。经 MockMvc 和真实管理服务，错配与查无此行各产生一次独立拒绝审计。分别断言 `xinjing:link target=3 status=409`、`xinjing:link target=null status=409`，无成功写入，响应和审计不含核验值。平台复验时在 sys_oper_log 查看 title 为 xinjing:link 的失败行，method 中有请求编号、target 和 HTTP 状态，oper_param 为空。实际落库未执行。
- J03 以本机 `python -B -X utf8` 和 jsonschema.Draft202012Validator 直接读取两次真实 Springdoc 导出，枚举 LinkIdentity 六个字段的 64 种组合。修复前 12 种混填被接受且空页不通过，修复后 64 项全部符合预期，只有四种完整组合合法。空页、待授权页和来源页通过，错误行被拒绝。选配 2 路径 3 操作，基础 12 路径 14 操作，基础与 React 基础快照按 JSON 比较一致。
- J04 模拟 ASCII 请求行含 8192 字符值共 8235 字节，加常规头、300 字节会话值及两个 4000 字节其他 Cookie 后共 16639 字节，超出原合计 16 KiB。将 Java 上限调为 32 KiB，与代理单行缓冲数值对齐。MockMvc 复验 8192 字符及已有 Cookie、8193 超限，未启动 Tomcat 或网关。新上限为全应用请求头容量设置，部署方需结合并发复验内存。
- J05 预关联 sub 拒绝首尾空白，含全角空格和不换行空格，待授权 expected_sub 仍精确核对。
- J06 [部署说明](../../java-backend-template/docs/operations/runtime.md#可选芯境部署)注明公钥只读挂载、容器内绝对路径、预检与启动检查边界。

### 显式空值及最终回归

```powershell
$env:MAVEN_ARGS='--offline --settings .mvn/maven-settings.xml -Dtest=XinjingEntryTest#explicitNullCannotMixLinkAlternatives -Dsurefire.failIfNoSpecifiedTests=false'
./service.ps1 verify
$env:MAVEN_ARGS='--offline --settings .mvn/maven-settings.xml'
./service.ps1 verify
```

增加显式 null 混填用例时，原记录类型把显式 null 当作缺省，预期 400 实得 200。仅在选配请求类型上拒绝显式 null，保留合法的未填写分支。最终全量运行中六个字段均验证拒绝，不进管理服务。两次修正后的选配导出按 JSON 比较相同，只有 sub 在属性中的排列次序变化。最终独立复验 64 种字段组合、12 种额外 null 组合及两类正常页和空页，结果全部符合预期。测试报告未检出核验主体样本或原查询。

03:24:12 返回 BUILD SUCCESS。Windows 控制契约 21 项通过。Maven 143 项，137 通过、0 失败、0 错误，跳过真实 Redis 2 项和 PostgreSQL 缓存 4 项。含 AccessManagementTest 23、XinjingEntryTest 12、SystemOpenApiTest 2、前批 J04 路径回归 7 项。保留 `app-server/target/openapi/system.json`、`app-server/target/openapi/xinjing.json`。未运行真实服务、数据库、Redis、代理、容器、Linux、React 类型生成或其他后端，跨端及真实部署由平台复验。

## 2026-12-27 · J02 第二轮与 J07

只使用临时密钥、MockMvc 和内存替身。Windows 在 Java 工程根依次执行以下命令。

```powershell
$env:MAVEN_ARGS='--offline --settings .mvn/maven-settings.xml -Dtest=XinjingEntryTest#lockedIdentityRemainsTheAuditTargetOnRepeatAndOccupiedMember -Dsurefire.failIfNoSpecifiedTests=false'
./service.ps1 verify
$env:MAVEN_ARGS='--offline --settings .mvn/maven-settings.xml -Dtest=XinjingEntryTest,AccessManagementTest,AccessPersistenceTest -Dsurefire.failIfNoSpecifiedTests=false'
./service.ps1 verify
$env:MAVEN_ARGS='--offline --settings .mvn/maven-settings.xml -Dtest=XinjingEntryTest#signedSubjectMustFitLocalStorageBeforeLookup+prelinkValidatesUtf8BeforeWritesAndPendingConfirmationUsesExactValue -Dsurefire.failIfNoSpecifiedTests=false'
./service.ps1 verify
$env:MAVEN_ARGS='--offline --settings .mvn/maven-settings.xml -Dtest=XinjingEntryTest,AccessManagementTest,AccessPersistenceTest,SystemOpenApiTest -Dsurefire.failIfNoSpecifiedTests=false'
./service.ps1 verify
```

**J02**。首次单例失败，管理员 7 将记录 17 关联成员 9 后，管理员 8 用正确主体再次确认 17、另用 18 关联已占用的 9，两个 409 审计目标均为 null。把编号登记移至查到并锁定待授权记录之后，保留独立拒绝审计。03:36:17 定向 44 项通过。MockMvc 经真实权限、控制器、管理实现与过滤器复验，成功记录仍以成员 9 为目标，两个 409 各自以内部记录 17 和 18 为目标。全程只写一次绑定，未写成员及角色，未泄露主体。原错配仍记录 3，查无记录仍留空。

**J07**。首次两项均失败。1025 字节主体在有效票据中到达准入判断，误转 #xj-denied。预关联到达登记逻辑，返回 409。两处复用相同本地存储约束，保持管理请求字段、票据独立上限和已有数据不变。

03:39:26 Windows 最终定向 BUILD SUCCESS，控制契约 21 项、Maven 48 项全部通过，无失败、错误或跳过。含 AccessManagementTest 23 项、AccessPersistenceTest 8 项、XinjingEntryTest 15 项、SystemOpenApiTest 2 项。

- 341 个三字节汉字加 1 个 ASCII 字符共 1024 字节。签名首跳按完整值到达待授权，预关联按原值登记并成功绑定。再加一字节、NUL 或首尾空白被拒绝，首跳返回 #xj-error 且未调用准入服务，预关联返回 400 且不触发仓储。4097 字节主体嵌在不足 8192 字符的有效票据中同样被拒。以非身份字段填充的 8192 字符票据通过，8193 字符被拒。
- 已有记录的 expected_sub 尾部多一个空格返回 409，保留已锁定目标 17，未绑定或写入成员。检查 XinjingEntryTest 的 XML 与文本报告，未检出测试主体和原始查询样本。
- 真实 Springdoc 复验 system 12 路径 14 操作、xinjing 2 路径 3 操作，文件内容与本轮修改前一致，继续保留在 Java 工程 app-server/target/openapi/。未改 SQL、依赖或请求字段。首管预关联要求见[数据库说明](../../java-backend-template/docs/database/README.md#芯境身份与首管)。
- 本轮只做离线定向回归。未接真实芯境、数据库、Redis、网关或模型，未测实库锁等待、审计落库、部署和派生应用。需平台在授权环境核对实际主体范围和落库结果。
