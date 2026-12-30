Status: done
Blocked by: 02 五模板公开声明与私有边界

# 05 React 开发及子路径发布

## What to build

代理与开发身份生效，公开路径支持根和子路径，浏览器及包内无私有输入。

## Acceptance criteria

覆盖 A1、A4、A6、R2-4。

- [x] 开发代理、根路径及子路径构建通过，浏览器能从子路径访问登录后的业务页。见[本机开发验收](../verification.md#本机开发验收)。

### 原计划的验证范围

- 代理与开发身份生效，公开路径支持根和子路径，浏览器及包内无私有输入。
- 以无私有文件的 / 与 /tools/ 构建、开发探针、代理和浏览器产物检查为证。

## Comments

Windows service.ps1 verify 通过，含 api:check、typecheck、lint、lint:styles、npm test。显式不可用 APP_ENV_FILE 与 VITE_LEAK 标记下 service.ps1 build production 分别构建 / 和 /tools/，预算通过且 dist 扫描无标记。Playwright 在独立端口运行 deployment-paths、host 共 3 项通过，含三头、模拟登录、子路径导航与刷新。Linux Nginx 和镜像待验。

补充 development 阶段及 UID 10001 缓存权限，生产仍默认 Nginx。Windows 运行项目布局及代理声明 14 项、typecheck、lint 与子路径 Playwright 3 项通过。已核对根开发 Compose 传入的 PUBLIC_PATH、独立 APP_ENV_FILE、代理地址和监听字段。镜像分层与容器用户写入仍待实测。

补验 public 静态资源复制路径。代理契约模拟嵌套环境文件，修复前未拒绝，修复后 serve 和 build 均拒绝。Windows 再次运行 service.ps1 verify，Node 71 项、Vitest 161 项通过。

补验后再次运行 service.ps1 build production，预算通过。子路径 Playwright 再次通过 3 项。Vite 提示后续 native 配置加载器对省略扩展名的导入支持有变化，未切换工具链。
