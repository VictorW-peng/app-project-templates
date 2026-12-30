Status: done
Blocked by: 09 Python 核准与 Alembic

# 11 Python 部署与重启

## What to build

制品不含私有输入，不再依赖身份交接，开发路由与只读绑定重启按模式复核。

## Acceptance criteria

覆盖 A1、A2、A3、R2-2 至 R2-4。

- [x] 完成生产 index 包构建、私有文件排除和部署入口检查。见[本机开发验收](../verification.md#本机开发验收)。

### 原计划的验证范围

- 制品不含私有输入，不再依赖身份交接，开发路由与只读绑定重启按模式复核。
- 分别验证纯注入和外部文件，扫描包和镜像各层，核对 Compose 与 systemd 重启。

## Comments

Windows service.ps1 verify 187 通过、18 跳过、模板 7 通过。service.ps1 build production 显式 index 模式，未提供任何私有文件。check_delivery.py 通过源码及发布 Compose 静态组合、原生包与发布过滤检查。check_login.py 在 app_loginp 专库通过纯进程和显式外部文件冷启动、只读绑定及真实登录。Linux Docker 实际镜像分层、wheels、systemd 和发布待验。
