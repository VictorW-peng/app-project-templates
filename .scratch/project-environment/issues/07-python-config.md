Status: done
Blocked by: 02 五模板公开声明与私有边界

# 07 Python 应用配置与连接

## What to build

FastAPI、短动作与服务入口统一配置和身份，按驱动构造连接，Oracle 保留 DBA 流程。

## Acceptance criteria

覆盖 A4、A6、R2-4。

- [x] 配置加载、进程覆盖、特殊字符与 TLS 非法输入回归通过，服务可启动。见[本机开发验收](../verification.md#本机开发验收)。

### 原计划的验证范围

- FastAPI、短动作与服务入口统一配置和身份，按驱动构造连接，Oracle 保留 DBA 流程。
- 覆盖 SQLAlchemy 特殊字符、TLS 校验、Oracle 服务名、schema 和健康头，失败不泄露秘密。

## Comments

Windows 已通过应用配置与 v2 加载用例 19 项，覆盖进程覆盖、特殊字符、开发容器回环替换和 TLS 拒绝。就绪探针和完整 verify 随数据库入口集成复测。

后续 Windows service.ps1 verify 通过 187 项，跳过 18 项，另有模板 7 项通过。隔离副本在回环端口用纯进程和显式外部文件两次启动，均核对就绪三头和登录，见[验证记录](../verification.md)。
