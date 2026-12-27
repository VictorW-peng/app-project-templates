# 应用接入助手联合评审

## 第 1 轮 · Java 和公共契约

2026-12-27，应用仓 main 工作树。Codex 与 Antigravity 对照[规格](spec.md)、[J2](issues/01-java.md)、[内部接口](../../standards/agent-access-v1.md)和对应的 Agent 客户端审查。**本部分代码评审通过，组合验收待完成。** 逐次复核、授权目录、两权取数、六种失败和审计一致。公开导出与 React 均为 12 条路径 14 个操作。网页 [R2](issues/02-react.md) 单列如下。

| 编号 | 等级与状态 | 证据与取舍 | 复验 |
| --- | --- | --- | --- |
| J01 | P2 已复验 | AgentBridge.java 36 与 foundation_client.py 对含逗号的配置处理不同。Agent 负责人已同步拒绝，避免歧义。 | 01 离线测试和[平台实测](platform-verification.md)已通过。 |
| J02 | P2 保留现行规则 | AgentBridge.java 86–88 校验所携带的 Origin。保留精确来源检查，未携带来源的纯 API 请求仍可用。 | 复验 Cookie 与 Bearer 两种调用，Python 和轻量端同口径。 |
| J03 | P2 已补说明 | standards/README.md 未列 v1 入口。关闭桥接后授权目录不再显示助手权限。 | 补入[标准索引](../../standards/README.md)，[回退步骤](../../java-backend-template/docs/database/README.md)明确先撤权再关桥接。 |
| J04 | P1 已通过 | 组合预验中，AgentAccessContractTest.java 76–77 在 services/backend/app-server 执行时仅查上一层和上两层的 standards，六个测试均找不到项目根的 agent-access-v1.json。 | 在模板、默认 services 布局及自定义服务目录复验，缺少样例时应明确失败。不得跳过测试或借用工作区外的副本。 |

审查使用工作树、内存及既有离线证据，未据此认定真实部署可用。

J04 已按 application.json 的 project_dir 定位公开样例。模板定向用例 13 项通过，平台用新生成的服务副本复跑 verify，路径 7 项、原协议 6 项全部通过。[平台记录](platform-verification.md)包含浏览器主流程与边界。

## 第 1 轮 · React 组合

2026-12-27，依据[R2](issues/02-react.md)和[工程验证](react-verification.md)核对。动态业务权限目录、聚焦后保留草稿、管理往返、入口守卫、代理及组合锁通过。**独立页未通过**。Carbon 核对常用交互和模板，Codex 以实际模块和内存宿主复现跨仓问题。

| 编号 | 等级与状态 | 观察 | 处理与复验 |
| --- | --- | --- | --- |
| R15 | P1 已复验 | 助手连续 401 且应用 me 有权，/tools/chat 重挂重试 6 次。换人后新身份请求旧 /chat/S，未见旧内容。涉及 browser-session.ts 第 104–126 行、AuthGuard.tsx 第 34–39 行、生成的 AgentProvider 和 ChatPage。 | [初始化器 R03](../../../project-initializer/.scratch/foundation-agent/review.md) 负责失效状态和清空旧选择。验 401 只复核一次，手动可重开，跨页和聚焦换人均不请求旧会话。 |
| R16 | P2 建议 | AppShell.tsx 第 30 行按地址精确匹配可能遗漏 /chat/*。没有应用顶栏的页面无权时缺少回首页入口。 | 随独立页验收核对返回路径，普通侧栏单独验收。 |
| R17 | P1 已复验 | 轻量版对话首页与独立页共用 Vite 的 AgentProvider 分块。明明只从助手动态引入的公式渲染器被计入基础脚本，实际生产构建 1,370,647 字节超过 1,300,000。 | 核对全部调用来源、静态与异步路径。保留原预算，补普通页面共享及静态引用反例，并在[派生项目](../../../project-initializer/.scratch/foundation-light/platform-verification.md)实测。 |

R15 由初始化器维护生成的独立页。修复后按 [R03 的记录](../../../project-initializer/.scratch/foundation-agent/platform-verification.md)在受控接口的实际宿主验证。首次直达本人历史正常，持续拒绝只触发一次复核，手动重开恢复。跨标签换人和同成员重新登录均清除旧选择。绝对路径变体另有五项浏览器验证。

## 第 2 轮 · 组合预算增量

R17 通过。仅对助手专用分块的既定异步渲染器分组。八种静态或普通页面共享路径均计回基础，入口、单块、基础总量超限 1 字节时仍报错。平台轻量子路径生产构建已通过，基础 1,105,388 字节，渲染器 3,376,505 字节，详见[装配验证](../../../project-initializer/.scratch/foundation-light/platform-verification.md)。

## 提交版联验

Java 与 Python 两种会话归属均完成新增和追加侧栏的实际服务验证。新建及追加两条路径分别核对生成文件后实跑。见[第六批应用验收](../foundation-acceptance/review.md)。
