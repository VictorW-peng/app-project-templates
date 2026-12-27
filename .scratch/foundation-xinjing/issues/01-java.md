# XJ-J · Java 核验首跳并复用原登录

按[规格 X1–X6](../spec.md)、[共同设计](../design.md)和[Java 规则](../../../java-backend-template/AGENTS.md)实施。只负责 `java-backend-template/`。先写 MockMvc 失败用例，使用临时测试密钥、受控时钟、缓存和成员仓储替身。与 Python、React 并行，公共契约由平台收口。

## 文件与顺序

1. `app-core` 的 `SecurityConfig`、`JwtAuthenticationTokenFilter` 仅分出精确 GET 首跳，先验票再识别旧 Cookie。`app-server` 的 `web/controller/auth/` 处理入口和固定 303，`application.yml`、标准环境模板及 `compose.yaml` 绑定配置。复用已有 JWT 库的公钥验签能力，与 `TokenService` 的应用凭据验证分开。核对 `RequestIdFilter`、异常及容器日志。
2. `app-system` 的 `UserDirectoryImpl`、`AccessManagementImpl`、`mapper/system/` 负责登记、已有绑定优先、开通与关联。`app-server/web/controller/admin/` 沿用权限注解。复用 `TokenService.issue`、`SessionProperties`、`AccessAudit`，`SysLoginService`、`UserDetailsServiceImpl` 和改密入口统一检查本地资格。`docs/database/` 仅交 PostgreSQL 新建及追加 DBA 输入、预关联首管说明。
3. `SwaggerConfig`、`SystemOpenApiTest` 分离可选 `xinjing` 导出，交 React 复用。同步 `docs/api.md`、`docs/STATUS.md`。模块 Java 包均在 `src/main/java/com/app/` 下。

## 验收

- [x] `SessionSecurityTest`、`TokenServiceTest` 和新增首跳测试覆盖 X1、X3–X6。带有效甲 Cookie 且未获准换人的失败首跳没有 Set-Cookie、撤销或旧身份响应。成功换人只撤甲原次，撤销失败不得签发，撤销后签发失败不得恢复甲，入口到期不影响新会话。
- [x] `AccessManagementTest`、`AccessPersistenceTest` 覆盖 X2、X5，包含同名、两人并发确认、管理身份保护、权限撤空与审计回滚。核对 303、错误和日志无原票据。
- [x] 按 [Windows 指南](../../../java-backend-template/scripts/windows/README.md)在工程根运行 `.\service.ps1 verify`。基础导出 12 路径 14 操作，可选导出 2 路径 3 操作，记录未做实库和平台联验。

## 实施交接 · 2026-12-27

Java 离线自验已完成。详见[验证记录](../java-verification.md)与[功能设计](../../../java-backend-template/docs/designs/foundation-xinjing.md)。基础及选配真实导出分别保留在 Java 工程 `app-server/target/openapi/system.json` 和 `app-server/target/openapi/xinjing.json`。Windows 完整验证 129 项通过、6 项真实缓存跳过，补充双线程竞争与冲突等测试后定向 29 项通过。未执行 DBA 输入，真实数据库、网关、前端与芯境联验交由平台。

## 首轮修复交接 · 2026-12-27

- [x] J01 基础角色失效或含管理授权时拒绝准入。事务回滚，旧登录保持有效。
- [x] J02 锁定后主体错配返回 409，仅用已核实内部编号记录独立拒绝审计，无部分写入。
- [x] J03 两类空页、完整组合与部分混填已按最终选配导出复核，显式 null 混填返回 400。基础 12/14 与选配 2/3 均已保留。
- [x] J04–J06 对齐入口容量，拒绝预关联首尾空白，补充公钥挂载及脚本检查边界。

完整离线 Windows 验证通过，控制契约 21 项，Maven 137 项通过、6 项真实缓存跳过。详见[修复复验](../java-verification.md)。真实库、部署与跨端复验由平台负责。

## 第二轮修复交接 · 2026-12-27

- [x] J02 锁到非空记录时保留内部编号。管理员重复确认、目标已占用和主体错配均返回 409，拒绝审计只记录已锁定的目标编号。查无记录时仍留空。核对没有多余绑定、成员和角色写入，也未泄露主体。
- [x] J07 首跳验签后与预关联登记前共用模板本地存储校验。主体按 UTF-8 至多 1024 字节，非空、无 NUL 和首尾空白，不截断、不修剪。expected_sub 按原文核对，完整票据仍独立限制 8192 字符。

[第二轮验证](../java-verification.md)记录红测、修复及未测项。Windows 最终定向 48 项通过，保留两份真实导出，内容不变。未修改数据库或管理请求字段。
