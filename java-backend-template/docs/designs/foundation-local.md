# J1 本地登录、应用授权与产线工装台账

## 1. 基本信息

Java 负责人按首批工单 J1 交付独立 React + Java 本地账号链路。验收 A1–A8 涵盖登录、建角色与开通、即时改权、退出、停用、来源与审计。无注册、续期、通用后台、历史迁移或外部登录。

## 2. 角色与权限矩阵

首管为用户和角色 1，拥有 *:*:*，可分配两种管理角色。member-manager 管理普通成员和普通角色分配，role-manager 定义普通角色并分配示例权限。两者均不能更改内置角色、本人或首管，成员管理员不能改管理成员。普通角色仅能获授查看示例业务。

## 3. 接口矩阵

路径省略 /api，写入为 JSON，接口与错误详见[接口规范](../api.md)。查询只读，整组替换幂等，新增重名冲突。登录仅接受 username、password，沿用失败锁定。网页成功只含 user 和 expires_in，API 另含 access_token 与 token_type。

|方法与路径|访问级别或权限|输入 → 成功响应|审计|
|---|---|---|---|
|POST /auth/login|匿名|LoginRequest → BrowserLogin 或 ApiLogin|登录|
|GET /auth/me|登录|无 → Me|无|
|POST /auth/logout|持有凭据|无 → 204|退出|
|PUT /auth/password|登录|PasswordChangeRequest → 204|改密|
|GET /admin/members、/admin/members/role-options|system:user:list|分页 → Member、RoleOption|拒绝|
|POST /admin/members|system:user:add|CreateMember → Member|创建|
|PUT /admin/members/{id}/roles|system:user:edit|SetRoles → Member|分配|
|PUT /admin/members/{id}/status|system:user:status|SetStatus → Member|启停|
|GET /admin/roles、/admin/permissions|system:role:list|分页或无 → Role、Permission|拒绝|
|POST /admin/roles|system:role:add|CreateRole → Role|创建|
|PUT /admin/roles/{id}/permissions|system:role:edit|SetPermissions → Role|授权|
|GET /business/example|business:example:query|无 → ExampleList|访问|

## 4. 数据模型与 DBA 输入

仅[新库输入](../database/README.md)。复用 sys_user、sys_role、sys_menu 和两张关联表的自增主键、账号与角色键唯一约束、关联复合主键。新增 session_version bigint 非空默认 0。无业务表和删除入口，保留期由部署方确定。

## 5. 状态与业务规则

每次核验有效成员、角色、权限和版本。停用 0→1 增版本，恢复 1→0 保留版本。动作和目标分别校验，越权 403，无效关联 400，缺目标 404，重名 409，存储异常 500。登录不暴露账号状态。

## 6. 事务、并发与幂等

主库写事务先锁目标，再查当前关系，校验后替换整组关联并写成功审计，任一失败回滚。按行锁顺序后写覆盖。签发沿用验密时版本，停用后旧凭据不能复活。换人时先记录实际撤销，再以同一请求 ID 记录新登录结果。成功审计写入后检查到期时间，响应按剩余秒数设置 Cookie。改密更新同时校验旧散列、当前会话版本和成员有效性。

成员角色与角色权限均按目标锁内读取的原集计算增减。差异按标识排序、分行写入，重复清空也记空差异，格式见[接口规范](../api.md)。

## 7. 缓存与 Redis

按应用、环境、随机登录标识隔离，缓存仅存成员、版本、渠道和起止时间。签名和缓存共用 UTC 绝对截止时间，默认 72 小时。退出只删本次，读取不回写。可选数据库缓存，失败关闭访问。

## 8. 外部依赖与异步

同源代理，网页写入先验准确来源和固定头。登录及操作事件同步写库，拒绝单独记录。无外部身份、异步队列或重试。

## 9. 文件、批量和敏感数据

无上传下载。密码限制 72 UTF-8 字节，BCrypt 存储，凭据与原始请求不进日志。仅记录应用、请求 ID、操作者、动作、目标、结果及必要授权标识。

## 10. 性能与容量

每页 1–100，角色关联最多 100。主体分页后批量查关联。峰值、索引计划、连接预算和延迟须在目标环境验证。

## 11. 测试计划

隔离 MockMvc、时钟、缓存序列化、Mapper 映射、事务失败与 Springdoc 12 个路径、14 个操作。平台另验真实 PostgreSQL 回滚与竞争、缓存故障、浏览器和网关。

## 12. 发布与回滚

先 DBA 预置首管与权限，核对密钥、应用名、来源和 Cookie 路径，再发布两端。监控拒绝、异常及审计。回退时停该组合并保留数据交 DBA，禁止重跑种子或恢复旧会话。

## 13. 未决项与风险

平台负责上线前真实 PostgreSQL、代理和派生验收，容量目标随目标环境确认。
