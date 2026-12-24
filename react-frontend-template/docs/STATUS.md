# 前端模板状态

## 当前实现

- 根目录 `service.sh` 和 `service.ps1` 统一管理安装、验证、构建、启停与清理。local/test 使用 Vite，Linux 原生生产与镜像共用 Nginx 模板。
- 构建写入固定的应用路径、对应环境的公开配置和接入清单。部署可替换公开配置和上游，无需重编译。交付边界见[交付指南](delivery.md)。

## 最近验证

- 2026-12-24 Windows：基座层目录 `src/platform` 改名为 `src/base`，import 路径、`tests/contract/import-boundaries.test.mjs` 以及 AGENTS.md、README 与 docs 中的“平台层”术语同步为“基座”；宿主平台协议命名（`PlatformRuntime` 等类型、`platform:*` 消息、`platformAppId`、`runtime.platform`、`platform-*.ts` 文件名）保留。`.\service.ps1 verify` 与 `build` 通过：Windows 控制器 21 项、OpenAPI、类型、ESLint、样式、Node 52 项、Vitest 113 项，构建预算通过。
- Windows 独立副本，Node.js 24.18.0、npm 11.11.0。通过 `.\service.ps1 install`、`verify`、`build production`。Windows 控制器 21 项、Node 52 项、Vitest 113 项通过。verify 使用本工程 OpenAPI 快照，包含类型、ESLint 和样式检查。Vitest 报告 jsdom 样式表解析警告。
- Windows 通过 `npm run test:e2e` 的 10 项和额外的 `/orders/` 子路径刷新检查。独立端口启动 test、查询状态、拒绝 production 重启并保留原进程、重启至 local、停止及清理均通过。Windows PowerShell 5.1 验证省略构建参数时采用生产默认值。
- WSL CentOS 10、Docker 29.9.3、Compose 5.7.1。通过 Linux 控制器契约和 `tests/ops/compose-smoke.sh`，本地镜像在 127.0.0.1:15010 就绪。生产预检拒绝越界端口、local 运行配置及带路径的代理地址。
- 断网 Linux 验证容器，Node.js 24.24.0、npm 11.21.3、Nginx 1.30.9。复用容器内 npm 缓存，从源码执行 `bash service.sh install production`、预检、后台启动、状态查询、重启到 test 和停服均通过。local 和 production 前台运行中断后退出，日志跟踪中断后实例仍健康，清理保留依赖和日志。
- 断网 Linux 验证容器通过 `bash service.sh verify`，控制器契约、OpenAPI、类型、ESLint、样式、Node 52 项与 Vitest 113 项通过。用 `project_package` 组装的独立静态目录通过原生 production 安装、预检、启动、状态查询、访问 `/app` 和停止。原生包包含[配置与回退说明](../deploy/source/README.md)。
- WSL CentOS 10、Git 2.52.0。Linux Git 发布契约 7 项及临时业务项目按标签导出源码通过。用断网容器内的 Node.js 和 npm 从 `v1.0.0` 打包原生归档，检查静态产物、接入清单、Linux 入口、部署说明和版本清单通过。解压后将站点目录只读挂载到断网 Nginx 容器，配置校验通过，成功访问归档中的 runtime-config.json。
- Nginx 1.30.9、jq 1.8.2。根路径与 `/orders/` 镜像均通过 `tests/contract/nginx-smoke.py`，覆盖刷新、运行配置更新、接入清单、静态 404、模拟上游 403、查询与请求体、健康路径改写和 Agent 首帧实时转发。
- WSL CentOS 10 临时业务仓库以 `v1.0.0`（A）和 `v1.0.1`（B）调用 `scripts/release.py --artifact image` 导出归档，完成 `prepare --load`、`check` 和 `activate`。B 的错误配置在切换前被拒绝，A 的运行配置仍可访问。正常切换至 B 后模拟健康探针失败，从 A 的部署目录重新激活并确认访问恢复。未推送远程镜像。

## 待验事项

- npm 安装时报告锁定依赖存在风险提示，尚未评估实际影响或变更依赖版本。
- `tests/contract/import-boundaries.test.mjs` 未接入 `npm test` 与 `verify`；单独运行时因 `src/app` 既有模块引用失败（`modules/registry.ts`、`routes/EmbedRoute.tsx`，以及被正则一并命中的 `App.tsx`、`shells/AppShell.tsx`），需决定豁免清单或修正分层。
- 完整原生归档尚未在目标机解压验收。真实 Java、Python 后端及 Agent 联调、远程镜像仓库和目标机升级回退仍需在授权环境验收。
