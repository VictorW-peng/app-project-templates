Status: ready-for-agent
Blocked by: 02 五模板公开声明与私有边界

# 05 React 开发及子路径发布

## What to build

代理与开发身份生效，公开路径支持根和子路径，浏览器及包内无私有输入。

## Acceptance criteria

覆盖 A1、A4、A6、R2-4。

- [ ] 代理与开发身份生效，公开路径支持根和子路径，浏览器及包内无私有输入。
- [ ] 以无私有文件的 / 与 /tools/ 构建、开发探针、代理和浏览器产物检查为证。

## Comments

Windows service.ps1 verify 通过，含 api:check、typecheck、lint、lint:styles、npm test。显式不可用 APP_ENV_FILE 与 VITE_LEAK 标记下 service.ps1 build production 分别构建 / 和 /tools/，预算通过且 dist 扫描无标记。Playwright 在独立端口运行 deployment-paths、host 共 3 项通过，含三头、模拟登录、子路径导航与刷新。Linux Nginx 和镜像待验。
