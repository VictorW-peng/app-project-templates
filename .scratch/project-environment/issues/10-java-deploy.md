Status: done
Blocked by: 08 Java 核准与 Flyway

# 10 Java 部署与重启

## What to build

制品不含私有输入，不再依赖身份交接，开发路由与只读绑定重启按模式复核。

## Acceptance criteria

覆盖 A1、A2、A3、R2-2 至 R2-4。

- [x] 完成 JAR、DBA 导出和部署入口检查，生产交付物的目标机验证另列。见[本机开发验收](../verification.md#本机开发验收)。

### 原计划的验证范围

- 制品不含私有输入，不再依赖身份交接，开发路由与只读绑定重启按模式复核。
- 分别验证纯注入和外部文件，扫描包和镜像各层，核对 Compose 与 systemd 重启。

## Comments

Windows JDK17 service.ps1 build local 与 verify 通过，check_delivery.py 核验打包 JAR、DBA 导出和 Compose 静态边界。app_loginj 真实 HTTP 检查在 PATH 的 JDK21 通过两轮冷启动、三头、子路径 Cookie、me、注销及撤销，Windows 启动器残留已核实并清理，测试改为直接用 JAVA_HOME。Linux 实际镜像分层、systemd、发布待验。
