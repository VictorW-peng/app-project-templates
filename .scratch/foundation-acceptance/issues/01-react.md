# 第六批容器验收 · React 生产镜像预算脚本缺失

平台在开发容器组合验收时发现生产网页镜像无法构建。按[前端交付指南](../../../react-frontend-template/docs/delivery.md)和[宿主契约](../../../react-frontend-template/docs/host-contract.md)，开发组合复用生产网页镜像，挂载公开配置。仅补齐镜像输入，不改变业务、预算、入口、代理和健康检查。

## 验收条件

- [x] 离线回归分别识别 Dockerfile 漏复制及构建上下文漏放行。保留默认拒绝策略，构建时检查 Vite 清单后才移除它。
- [x] 核对生产配置、静态资源、Nginx 脚本与模板，验证原生产构建和代理规则。记录 Windows 实测与自审。
- [x] 平台在 WSL Docker 通过 Nginx 镜像和初始化器只读挂载后的健康检查。

## 2026-12-27 Windows 离线复验

1. 新增 `tests/project-shape.test.mjs` 用例。原始配置 5/6，报缺少 `COPY`。仅修 Dockerfile 后仍为 5/6，报缺少 `.dockerignore` 例外。仅增加一条精确路径放行后 6/6。测试检查两阶段显式输入和顺序，不模拟 Docker 引擎。
2. `node --test tests/project-shape.test.mjs tests/bundle-budget.test.mjs tests/contract/proxy-declarations.test.mjs` 25/25。根和子路径使用受控请求，Nginx 仅静态核对代理模板和 `bash -n deploy/nginx/start.sh`。
3. Node 24.18.0，设置 `npm_config_offline=true` 和 `PUBLIC_PATH=/tools/` 后运行 `.\service.ps1 build production`。入口 33,390 B，静态图 759,044 B，最大块 338,488 B，合计 794,626 B，预算通过。Vite 仍有未来原生配置加载器的扩展名提示。
4. 自审核对 `dist` 的 BUILD_ENV、PUBLIC_PATH、首页资源前缀、接入清单、Vite 清单和公开配置。Nginx 阶段仍只从构建阶段取静态产物，启动脚本和模板由源码提供。未改凭据、生产校验、上游、路由或业务。开发组合挂载及探针条件已告知平台。

## 首轮 R01 · 标签发布缺少预算模块

- [x] 在 `scripts/release.py` 的 `INPUTS` 精确加入 `scripts/bundle-budget.mjs`。镜像和原生包构建共用这份导出，运行包内容和预算不变。
- [x] Windows 离线执行 `python -B tests/ops/test_release.py ReleaseInputTests -v`。修复前，Dockerfile 本地 COPY 源缺少对应发布输入，仅复制发布清单中的脚本后执行实际预算入口报 `ERR_MODULE_NOT_FOUND`。修复后使用最小 Vite 清单验证相对导入，2/2 通过。`node --test tests/project-shape.test.mjs tests/bundle-budget.test.mjs` 17/17，定向 `git diff --check` 通过。
- [ ] 已为 Linux 标签导出用例补充两个脚本的存在性断言。该用例会建临时提交和标签，本轮未执行，未实际发布、构建镜像或原生包。后续组版须将两个脚本一同纳入业务标签。

## 第六批派生复验 · 顶栏键盘与侧栏聚焦

- [x] 对照平台轻量 drawer 根路径 40/42 的日志。在隔离副本复现首个 Tab 到助手按钮，改为按顶栏真实链接和按钮逐项验证 Tab 焦点，最后仍要求用户菜单获得焦点且 Enter 展开成员入口。普通模板仍首个 Tab 到菜单。
- [x] 受控模拟返回顺序。先完成宿主 me 时，原版的两次 me 和关闭断言通过。挂起第一次 me、确认页面遮挡后先放行助手 409 时，原版仅发出一次 me，解除遮挡后助手仍展开。原初始化器模板在 Suspense 隐藏期间提前清理布局订阅。已交接初始化器，应用仓只改测试和[运行说明](../../../react-frontend-template/docs/guide.md#验证)，保留原 +2 断言和时限，新增反序回归直接统计发出的请求，允许旧请求被取消。
- [x] Windows 隔离副本保留原 drawer 配置，按初始化器最新 AgentProvider 和 AgentSlot 更新两个身份订阅。设置 `PLAYWRIGHT_AGENT_DRAWER=1`，根路径 `agent-drawer.spec.ts` 和 `visual-accessibility.spec.ts` 12/12，`/tools/` 下 `deployment-paths.spec.ts` 和 `agent-drawer.spec.ts` 5/5。首次诊断冷启动曾在导航阶段超时，后续在原时限复现并验证。普通模板根路径首屏与键盘 2/2，类型、定向 ESLint 和 Prettier、指南测试 3/3 通过。只用模拟接口与本机回环。
- [x] 平台从更新后的初始化器重新派生，完整根路径 43 项、子路径选测 22 项通过。旧初始化器缺少订阅修复时，挂起期间的 409 回归仍会失败。
