# Java 独立服务状态

单模块 Spring Boot HTTP 服务使用 `startup.json` 管理三套环境。`/health` 用于探测，示例接口限 `local`。CLI 需要另行设计，其他能力见[能力选择](feature-selection.md)。

## 模板验证记录

2027-01-01，Windows 文档检查通过。源码与模拟派生目录的相对链接和锚点均有效。核对能力选择、初始化清单与原生包运行说明。

- Windows（2026-12-30）在 JDK 17、PowerShell 5.1 和 7 上完成离线 `verify`，控制脚本 28 项、Java 测试 7 项通过。隔离副本验证了重复启动、JAR 复用与重建，`/health` 返回 200。
- WSL CentOS 10 通过向导、控制器、JAR 复用及清理脚本检查，生产镜像构建通过。脚本替身测试未运行真实 JVM。

## 待验

Linux 真实托管、标签打包、镜像分层扫描、Compose 和派生项目联验仍需在目标环境完成。
