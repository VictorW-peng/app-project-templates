# Java Service Template

Windows 原生安装、验证、构建、启停与清理见 [windows/](windows/README.md)，Linux 继续使用原 `.sh`。

独立 Spring Boot HTTP 服务模板，单 Maven 模块，无 React、若依管理体系、数据库或 Redis 依赖。工具链沿用仓库 JDK 17.0.20 / Maven 3.9.16，Spring Boot 4.0.3。

- [文档入口](docs/README.md)
- [初始化新项目](docs/initialization.md)
- [能力选择](docs/feature-selection.md)
- [开发规则](AGENTS.md)

## 本地开发

在 Linux/WSL 的本工程目录执行，需要 Bash、JDK、Maven、flock、setsid 和 curl。Windows/Mac 的原生启停未验证。

```bash
bash ./install.sh
bash ./verify.sh
bash ./start.sh local
bash ./stop.sh
bash ./build.sh production
```

默认端口 18084。`/health` 返回存活状态；local 提供 `/api/example/greeting?name=Ada` 和 `/v3/api-docs`，test/production 不注册示例和 OpenAPI 路由。当前没有正式业务接口或用户权限体系。

直接维护可提交的 `.env.local`、`.env.test`、`.env.production`，无需复制配置示例；只支持其中列出的非敏感键，格式为不带引号的 `KEY=value`；进程环境优先。start 会先构建再启动单 JVM，更新代码使用 restart；生产由外部服务管理器注入配置。

`build.sh` 生成 `dist/app.jar`、生产配置示例、运行说明和 SHA256SUMS；构建跳过测试编译与执行，完整检查使用 verify。详见 [运行说明](docs/operations.md) 和 [状态](docs/STATUS.md)。

清理使用 `bash ./clean.sh`：仅删除构建产物和检查缓存，保留 `.env`、虚拟环境、运行日志和 PID 诊断；存在 PID 记录时先调用 stop.sh。清理脚本拒绝符号链接和越界目标。
