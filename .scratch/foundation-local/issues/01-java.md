# J1 · 实现 Java 本地会话、成员授权与示例访问

**平台已审阅，用户已授权实施。** 先读[规格](../spec.md)、[共同契约](../design.md)、[Java 规则](../../../java-backend-template/AGENTS.md)和[业务模块规则](../../../java-backend-template/app-business/AGENTS.md)。可与 [R1](02-react.md) 并行，不依赖页面或原型。J1 负责 Java、DBA 输入和公共认证文档，禁止写 React、初始化器或其他模板。

## 实施顺序与文件

除第一项公共文档外，以下路径相对 `java-backend-template/`。各模块 Java 文件位于 `src/main/java/com/app/`，同包测试在 `src/test/java/com/app/`。

1. 在仓库 `standards/auth-contract.md` 标明 Java + React 的网页扩展、Bearer 行为与验证样例。按 [设计模板](../../../java-backend-template/docs/designs/template.md) 在 `docs/designs/foundation-local.md` 固化已审结论，再写失败测试。先确定 Springdoc DTO、返回 schema 和导出，尽早交给 R1。
2. 在 `app-common` 的 `common/core/service/UserDirectory.java`、成员模型及 `app-system` 的 `system/service/impl/UserDirectoryImpl.java`、`system/mapper/Sys*Mapper.java`、`src/main/resources/mapper/system/Sys*Mapper.xml` 补版本和有效授权查询。按成员状态、角色状态和删除标记、有效权限行统一过滤，避免每个角色一次查询。复用关联表 Mapper，处理空集合。分页先取主体再批量补关系，保留正确 total。
3. 在 `app-core` 的 `core/web/service/{TokenService,SysLoginService}.java`、`core/config/{SecurityConfig,ResourcesConfig}.java`、`core/security/{filter,handle}/` 及 `app-server` 的 `web/controller/auth/`、`web/domain/` 实现会话契约。覆盖 `JwtAuthenticationTokenFilter`、`LogoutSuccessHandlerImpl` 和认证入口。退出过滤器不能先于来源校验产生副作用。只开放指定匿名方法，移除旧 `/logout` 别名。登录仅接受账号密码，移除图片挑战、专用依赖与配置。登录审计不得在签发失败时记成功。
4. 在 `app-server` 的 `web/controller/admin/` 增加成员、角色授权入口和显式 DTO/VO 转换。管理 Service、事务与持久化归 `app-system`。复用 `@PreAuthorize("@ss.hasPermi('…')")`，Service 再验目标和可分配范围。示例仅在 `app-business` 的 `business/example/{controller,service,domain,assembler}/` 提供受保护只读接口，无独立安全配置或数据库。校正 `app-core` 的 `core/web/exception/GlobalExceptionHandler.java` 相关状态映射。按契约补齐最小审计写入和拒绝记录，禁用原文记录。
5. 修改 `docs/database/postgresql-schema-and-seed.template.sql`、`docs/database/README.md`，交付首管占位输入、版本列、权限和角色种子说明。同步 `app-server/src/main/resources/application.yml`、三份标准 `.env`、`compose.yaml` 中受影响设置，保留受控秘密注入。更新 `docs/api.md`、`docs/operations/cache.md`、`docs/project-guide.md`、`docs/STATUS.md` 及受影响的派生契约。禁止自动初始化数据库。

## 验证与交接

**J1 首次评审的 R01、R02 已修复，R03–R05 同路径调整已完成离线自审。** [验证记录](../java-verification.md)包含失败与修复证据和审计格式。精简登录已完成离线验证，已重新导出 12 条路径和 14 个操作，保留真实文件供 R1 同步。待平台增量复审及真实环境复验。

- [x] 按已确认的精简契约移除图片验证码接口、字段、依赖和配置，重导 12 条路径的 14 个操作并通知前端。确认登录、错密、授权、撤销及审计仍正常。

- [x] 扩展 `AuthControllerContractTest`、`AuthControllerAdviceTest`、`AuthenticationEntryPointImplTest`、`LogoutSuccessHandlerImplTest`。把旧的“权限变更触发 refreshToken”断言改成固定到期。补可控时钟、缓存序列化、完整安全过滤链测试，覆盖 A1、A5–A7、混合凭据、停用与签发交错、注销时缓存失败。
- [x] 管理和示例分别测 A2–A4、A8，至少验证匿名 401、普通角色真实 403/200、无 me 直接撤权、内置及本人保护、重复与回滚、权限种子映射、脱敏。业务用例放在 app-business，server 验证安全装配、认证及 OpenAPI。只用管理员或只测 MockMvc 单控制器不足以验收。
- [x] 在 Java 工程按 [Windows 说明](../../../java-backend-template/scripts/windows/README.md) 执行 `./service.ps1 verify`，记录实际通过及跳过项。仓库根执行 `python -B -m unittest discover standards/tests -v`。本次已校验 Springdoc 的 14 个操作、响应结构、访问方式和鉴权错误，导出 `app-server/target/openapi/system.json` 交 R1，等其完成对比再清理本次导出。
- [x] 阻塞范围仅限相关步骤。管理入口和公共契约的范围由平台审阅，规则文本如需调整交协调者处理。本机不得自行接库。真实 PostgreSQL、并发事务、代理与派生验收由平台在已获准环境执行。没有证据时保留未测。
