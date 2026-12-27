# XJ-R · 前端验证

2026-12-27，Windows，Node.js 24.18.0，应用子仓 main。按[工单](issues/03-react.md)使用本地文件、现有依赖、模拟浏览器会话及回环 HTTP 替身。未连接真实芯境、模型、数据库或业务服务。根路径与子路径分别使用检查为空闲的 18146、18147，Playwright 负责启动和停止临时前端。

## J03 选配类型复核

- 2026-12-27，Windows。显式指向相邻 Java 03:24:04 的 xinjing.json，先执行 `npm run api:check -- --xinjing` 确认旧快照过期，随后单独执行 `npm run api:sync -- --xinjing`。基础与选配 api:check、`npm run typecheck` 均通过。新选配快照保留管理 GET 和 POST，剔除首跳；生成的 types.gen.ts 已更新，index.ts 内容不变。基础快照 12 路径 14 操作及两份基础类型逐字节不变。
- 内存 TypeScript 用例核对 pending_id 与 expected_sub 或 sub 分别搭配 member_id 或 display_name 与 role_ids，四种请求均能赋给实际生成的 body 类型。成员模块的 IdentityLink 拒绝缺 expected_sub 或缺角色的输入。生成器保留可选字段，不能靠生成类型强制表达全部互斥条件。
- 用现有 AJV 对 React 选配快照枚举 64 种字段组合，只有上述四种完整组合合法，空白与前后空格预关联反例均拒绝。anyOf 接受空页和两类正常页，拒绝错误行。内存模拟 HttpClient 验证四种 POST 及两类分页解析，空成员列表不发来源请求。未访问真实服务。该次同步未改前端行为、旧示例、超时或门禁。

## R01 和 R02 首评修复

- 先红。Windows 受控 Chromium 在根路径串行执行 `npm run test:e2e -- tests/e2e/xinjing.spec.ts -g R0 --workers=1`，新增 4 项均按预期失败。开通成功后放行旧成员页，新成员缺失。预关联 409 后放行旧首访页，已处理行仍在。按 Escape 或后退后找不到“继续编辑”。
- R01 的两类查询共用 `members` 键前缀。TanStack Query 在尚无首份数据时会复用正在执行的请求，单独失效缓存不会取消它。仅在芯境变更成功和冲突时调用 `resetQueries`，中止两类旧请求、重置缓存并重新拉取活动页。原请求信号仍贯穿成员页及批量来源请求。测试核对中止、无需手刷、成员出现、待授权旧行消失和 POST 次数。
- R02 使用已有 `useDiscard`，完整主体、显示名、角色及所选成员均纳入未保存判断。Escape、关闭和取消可选择继续编辑或放弃，浏览器后退也可恢复输入或退出。测试核对表单回显、选中状态、无持久化、放弃零写入、409 后重新打开为空以及跨标签换人时撤下确认和草稿。没有新增存储或会话逻辑。
- 修复后根路径芯境文件 12/12。随后补充换人后才放行旧成员 GET 的验证，核对请求取消、旧列表不可见、不再为旧身份补查来源。

- 子路径首轮 12/13，新增换人测试把拒绝提示里的“请联系应用管理员”当成姓名。改为精确匹配姓名并核对拒绝标题后，换人迟到响应在根路径与子路径各 1/1。未弱化列表撤下、请求中止、来源及提交次数断言。
- 预关联输入补测先红，旧表单未拒绝首尾空格。现在显示并校验首尾空白和 UTF-8 1024 字节上限，不修改原值。用普通空格、全角空格、不换行空格、多字节 1025 和 1024 字节分别核对不提交与允许提交。待授权输入的首尾空白仍原样送入 expected_sub，模拟 409 后重新核实。最终根路径芯境文件 15/15。子路径按 subject 过滤复测 3/3。工程 typecheck 和改动文件 ESLint、Prettier 通过。本轮按平台要求不跑完整 verify、旧示例或生产构建。

## 落地与授权

- 普通应用仍按原登录和成员表工作，三环境和公开样例默认 local。芯境模式启动在守卫和会话恢复之前解析精确路径和固定片段。失败只进入本标签结果卡，聚焦、历史、页面恢复、广播和手动复核均不会读取旧登录。本地入口仅在显式开放时展示，失败保持隔离。成功标记清除后通知其他标签复核，页面内容仍取决于 me。未改动助手逻辑或组合锁。
- 成员页按授权显示待授权及预关联操作，按可见成员批量获取来源。核实完整主体后，待授权发送 pending_id 和 expected_sub，预关联发送 sub。目标明确二选一。保护本人、已关联、停用和管理身份，禁止同名默认选择。完整输入只保存在弹窗，关闭、成功或冲突即销毁，409 重取列表。接入时本地新建账号保留 xj- 前缀给系统使用。
- 首跳从同源代理直接到会话服务。精确路径独立处理，长度边界为 8192，转发前剥离来源与内部服务头。Vite 清除日志中间件能看到的查询部分，处理上游断开和非约定跳转。Nginx 关闭该入口请求及错误日志，默认未接 404。网关及落地页禁止缓存、携带来源。原有助手代理、内部路径隔离、业务代理和部署插槽保留。

## 红绿证据

| 检查 | 观察 |
| --- | --- |
| 启动与会话 | 先红 6 项，原有 16 项通过。实现后两文件共 22 项通过。成功标记配合 401 仍不能取得身份。 |
| 代理与 Python | 初始缺入口代理和 application 范围，两项契约断言失败。HTTP 替身自身默认 16 KiB 无法同时接纳上限参数和大 Cookie，改用与入口同样的 32 KiB 后，验证上限可达、超限不转发、无来源、保留 Cookie、上游断开走干净错误地址。 |
| 成员管理 | 新增浏览器检查先有 3 项在缺少登录来源列处失败，已有隔离场景 4 项通过。随后按对话框实际可访问名称定位取消按钮，身份断言只检查顶栏。 |
| 落地响应头 | 子路径实测 Vite 默认 HTML 响应覆盖 no-store 为 no-cache。只在 login 和 app 两地址保留 no-store，连同 no-referrer 复验通过。 |
| OpenAPI | 先检查 Java system 基线。使用 Java 的 xinjing 实际文件执行 npm run api:sync -- --xinjing 和 npm run api:check -- --xinjing，选配单独生成管理一条路径两个操作。未生成首跳客户端，未重写基础快照。 |

## 工程回归

- Windows `npm run test:e2e` 根路径 33/33。子路径 `/tools/` 执行 xinjing 和 deployment-paths 两文件 9/9。增强新开通成员的来源、再进入及 409 后刷新断言后，子路径两项另跑 2/2，根路径全量已包含增强断言。覆盖旧标签的成员操作确认框在换人后撤下、无授权成员的空态和普通模式不发身份补充请求。
- `npm run antd:lint` 通过，示例模块原有 7 条弃用提示。Git Bash 对 `deploy/nginx/start.sh` 做 `-n` 检查通过。代理与 Python 范围定向测试 9/9。
- `.\service.ps1 build production` 成功，入口 33,372 B、首屏静态依赖图 759,020 B、最大块 338,488 B、总量 794,148 B。预算未改。Vite 提示将来的 native 配置加载器需要补全导入扩展名。
- 首轮 Windows verify 与浏览器回归并行，控制器 21 项、基础 api:check、类型、ESLint、stylelint、Node 63 项通过。Vitest 157/161，失败集中在未改动的 reference-examples.test.tsx 的 CRUD、流程、复杂表单和权限矩阵，均为原 10/30 秒超时。未更改断言、时限或并发配置。

## 追加排查 · 旧示例

- 先单独跑完整 verify，158/161。CRUD 10,492 ms，流程筛选 10,237 ms，另一个 runtime-state-contract-example.test.tsx 的既有读取用例 6,801 ms 超过 5 秒。平台在未接芯境的 PY2 副本复现前两项。以下仅调整授权的 reference-examples.test.tsx，不动示例应用、其他测试或运行限额。
- Windows `.\node_modules\.bin\vitest.cmd run tests/integration/reference-examples.test.tsx --maxWorkers=1 --reporter=verbose` 先红 3/5。临时 performance.now 分段计时见 CRUD 初次挂载 4,770 ms，输入两字 1,329 ms，查询按钮操作 1,877 ms，结果查找 26 ms。流程标签切换 4,232 ms，输入 1,932 ms，查找结果 16 ms。两例分别在切换权限操作尚未结束时超时，后续延迟与下一例重叠，未把这段耗时归为单独的渲染成本。复杂表单四项点击后粘贴各用 3,052–3,403 ms。
- 先只调整按钮、开关、标签的点击模拟，保留原有可访问角色与名称断言，核对可用性后通过 Testing Library 派发 click。单文件 5/5，CRUD 7,606 ms、流程 8,752 ms。再加入指针可用性检查，已定位的字段直接聚焦后按键或粘贴，并核对输入回显。保留申请人键入、单价清空与逐键输入、预算断言。两文件单 worker 7/7，CRUD 和流程分别 6,400 ms、6,400 ms，表单 7,333 ms，未改动的运行状态用例 2,143 ms。随后将直接聚焦放入 act，避免测试外更新提示。已删除计时标记。
- 另用进程替身模拟存在相邻 Python 工程但未指定来源的裸跑，检查脚本只调用一次既有 Windows 解释器和 `--scope application`，以基础快照模拟导出的生成比对通过。未启动真实 Python 服务。

- 最终原配置完整 `.\service.ps1 verify` 仍未通过。Java 两份 api:check、Windows 控制器 21 项、类型、ESLint、stylelint 和 Node 63 项通过。Vitest 41/43 文件、158/161 项通过。reference-examples.test.tsx 的 CRUD、权限矩阵分别 11,112 和 14,213 ms，未改动的 runtime-state-contract-example.test.tsx 首项 6,003 ms，均为超时。工作流与复杂表单通过。不同轮次的慢项与耗时有变化，没有确认单一环境根因，未继续重跑整套或改动其他文件。

- 最终代码单独执行 `.\node_modules\.bin\vitest.cmd run tests/integration/reference-examples.test.tsx --maxWorkers=1 --reporter verbose tests/integration/runtime-state-contract-example.test.tsx`，两文件 7/7。CRUD、流程、表单、权限矩阵依次为 7,411、7,491、8,259、5,325 ms，运行状态读取 2,214 ms。无 act 警告，jsdom 仍有样式表解析提示。此结果不替代完整门禁。

## 复现与边界

从 react-frontend-template 运行，按[宿主契约](../../react-frontend-template/docs/host-contract.md#单独同步管理类型)指定两个本地导出文件。Windows verify 使用 OPENAPI_SOURCE 指向相邻 Java 的 app-server/target/openapi/system.json。选配检查使用 XINJING_OPENAPI_SOURCE 指向同目录 xinjing.json。直接同步 Python 派生时选择已安装的解释器和 application 范围，无需 uv 新建环境。

Playwright 使用模拟 API、临时 HttpOnly Cookie 和固定 303，无原始票据。Node 回环替身只记录长度与布尔值。生产配置做静态契约和 shell 语法检查。未实际运行 Nginx 或镜像，未验证公司网关、真实签发撤销和并发事务。真实派生、Java/Python 策略与签名验证、有无助手及轻量组合由各端和平台联验。
