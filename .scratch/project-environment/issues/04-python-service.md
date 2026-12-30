Status: done
Blocked by: 02 五模板公开声明与私有边界

# 04 独立 Python 服务

## What to build

HTTP 与 CLI 一致加载，无库无首管，健康身份和独立构建交付。

## Acceptance criteria

覆盖 A1、A4、A6、R2-4。

- [x] Windows HTTP 与 CLI 配置检查通过，独立服务健康及示例接口返回 HTTP 200。见[本机开发验收](../verification.md#本机开发验收)。

### 原计划的验证范围

- HTTP 与 CLI 一致加载，无库无首管，健康身份和独立构建交付。
- 以 HTTP 和 CLI 两种模式验证相同特殊字符、空值、显式文件错误、探针与交付物。

## Comments

Windows 原生 ./service.ps1 verify 通过，控制器 21 项通过。Python 17 项通过、11 项跳过，包含 CLI、开发和生产探针及假私有文件归档排除。Linux 标签包及镜像分层待验。
