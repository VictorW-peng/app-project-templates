Status: done
Blocked by: 02 五模板公开声明与私有边界

# 03 独立 Java 服务

## What to build

IDE 和原生命令使用同一配置，健康三头和生产省略，外部运行文件与无私有文件交付。

## Acceptance criteria

覆盖 A1、A4、A6、R2-4。

- [x] Windows 服务入口、监听参数、健康检查和示例接口通过。见[本机开发验收](../verification.md#本机开发验收)。

### 原计划的验证范围

- IDE 和原生命令使用同一配置，健康三头和生产省略，外部运行文件与无私有文件交付。
- 验证主入口与服务命令的三环境配置、健康正文和身份头，检查独立交付物。

## Comments

Windows 原生 ./service.ps1 verify 通过，控制器 21 项通过。Java 6 项通过，另验 JAR 只读监听参数。Linux 标签包及镜像分层待验。

独立 Java 镜像使用 APP_ENV 选择环境，默认 production。Git Bash 运行 tests/runtime-contract.sh 通过，真实镜像未启动。
