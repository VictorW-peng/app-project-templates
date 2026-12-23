# AI 业务开发指南

## 读取顺序

1. 根 `AGENTS.md`。
2. 目标目录的 `AGENTS.md` 与其本地规范；后端阅读[项目开发约定](../backend/docs/development.md)，Java 通用写法遵循[泰山版编码规约](../../standards/java/alibaba-java-taishan-coding-standard.md)。
3. 后端正式功能先填写 [`后端功能设计模板`](../backend/docs/designs/template.md)，再读取目标模块、同类测试、权限码和数据库 Mapper。

## 使用前的能力选择

首次派生按 [框架使用指南](project-guide.md) 确认使用方式、身份、路径与验收边界；Java 专项能力的用途、成本和实现限制见 [能力选择](feature-selection.md)。复用已确认决定，只补问新增或冲突项，不以默认值或沉默代替用户选择。

## 项目事实

- 后端：RuoYi 3.9.2、Java 17、Spring Boot 4.0.3、Spring Security、原生 MyBatis XML、PageHelper、PostgreSQL、Redis。
- 前端：React 19、TypeScript、Vite、Ant Design、TanStack Query、Zod。
- API：后端使用 `/api/*`，浏览器前缀由 `PUBLIC_PATH` 派生，根部署为 `/api/*`；RuoYi 业务成功码是 `200`，分页响应使用 `rows` 与 `total`。
- 范围：认证、用户、角色、部门、菜单权限、字典、操作日志和登录日志。

## 跨层开发顺序

1. 明确接口路径、RuoYi 权限码、字段、错误和验收条件。
2. 修改 Controller/Service/Mapper；平台主库保持 PostgreSQL SQL，Oracle 扩展业务使用独立 Mapper 并遵循 [`多数据源接入`](../backend/docs/operations/datasources.md)。
3. 启动本地后端后从 Springdoc 同步 OpenAPI：

   ```bash
   cd frontend
   OPENAPI_SOURCE=http://127.0.0.1:8080/api/v3/api-docs npm run api:sync
   ```

4. 在 `frontend/src/modules/` 实现页面，通过 runtime `apiClient` 访问接口。
5. 补 MSW、Vitest 或后端测试，验证后清理生成物。

新增或修改接口时还必须阅读 [`后端接口开发标准`](../backend/docs/api.md)，先确定匿名、仅登录或权限控制级别，再实现响应、参数校验、事务、操作日志、数据权限和对应安全测试。

接口输入输出必须使用 Request DTO、Response VO 和显式 Assembler；错误响应按[`业务错误码标准`](../backend/docs/api.md#错误码)提供稳定 `errorCode`。新增外部 HTTP 调用必须传播 `X-Request-ID`，运行观测按[`健康检查与可观测性`](../backend/docs/operations/observability.md)执行。

## business 自定义业务模块

business 模块已创建为 [`platform-business`](../backend/platform-business/README.md)，父工程聚合、依赖版本管理及 server 引用均已接线。后续自定义业务先阅读模块 AGENTS.md 和 [`业务模块二开标准`](../backend/docs/development.md)，在既有模块内按领域开发：

1. 在 `com.platform.business.<domain>` 新增实际领域的模型、DTO/VO、Assembler、Service、Mapper 和错误码。
2. Mapper XML 放在 `platform-business/src/main/resources/mapper/business/<domain>/`，测试位于该模块对应领域测试包。
3. 业务模块只默认依赖 `platform-common`；确需用户、部门等平台模型时再依赖 `platform-system`。
4. Controller 放在同领域 `controller/`，与 Domain、DTO/VO、Assembler、Service、Mapper、XML 和业务测试一起归属 `platform-business`；server 仅启动聚合，不新增自定义业务接口代码。
5. 前端在 `frontend/src/modules/<feature>/` 增加对应模块，权限码与后端保持一致。

不要为每个 CRUD 新建 Maven 模块；已预建的 business 是统一业务入口，其他空领域、通用 CRUD、示例接口或虚构数据模型不得提前生成。正式业务仍须先填写功能设计模板。

## 数据库与安全

- 不在启动、安装、构建、测试中执行 `backend/docs/database/` 的 SQL。
- 所有数据库变更交给 DBA/独立变更流程。
- 前端 token 由认证运行时保存在内存和 `sessionStorage`，按应用 ID 与环境隔离，刷新后恢复；业务模块不直接访问存储。生产凭据由运行环境注入。
- 新增或修改环境变量时，同步前后端对应的 `.env.local`、`.env.test`、`.env.production`；按配置主题使用中文标题和空行分段，并为每个变量添加紧邻的中文备注，写清用途、单位、默认/必填策略和敏感性。
- 删除、导入、批量授权和日志清理必须同时有前端按钮权限与后端 `@PreAuthorize`。

## 验证命令

```bash
cd backend
bash ./verify.sh

cd ../frontend
npm run api:check
npm run lint
npm run lint:styles
npm test
npm run build
```

不要通过删除测试、提高体积阈值或放宽权限来制造通过结果。
