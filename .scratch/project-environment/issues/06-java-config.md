Status: done
Blocked by: 02 五模板公开声明与私有边界

# 06 Java 应用配置与连接

## What to build

Spring、短动作与服务入口统一配置和身份，按字段构造主库，缓存和 Oracle 按条件启用。

## Acceptance criteria

覆盖 A4、A6、R2-4。

- [x] 应用读取分字段连接与条件缓存配置，原生构建、数据库短动作和本机启动通过。见[本机开发验收](../verification.md#本机开发验收)。

### 原计划的验证范围

- Spring、短动作与服务入口统一配置和身份，按字段构造主库，缓存和 Oracle 按条件启用。
- 覆盖 JDBC 特殊字符、TLS 校验、缓存条件、扩展数据源和健康头，失败不泄露秘密。

## Comments

Windows 运行 service.ps1 build local 成功。tests/ops/test_startup.py 两项通过，含安装收据、数据库字段、条件缓存、芯境、文件与空值。新增 JVM 进程输入测试待全套 verify，健康响应待专库启动。

后续 Windows JDK 17 运行 service.ps1 verify，Surefire 汇总 147 项中跳过 6 项，零失败。JDK 17 实库短动作和 JDK 21 本机 HTTP 就绪三头、登录及注销见[验证记录](../verification.md)。
