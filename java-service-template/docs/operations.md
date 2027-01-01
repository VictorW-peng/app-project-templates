# Java 独立服务运行说明

## 本地开发与脚本管理

原生包只需 Java 17 和下述 Linux 运行工具，无需 Maven。源码构建要求 JDK 17 与 Maven 3.9.x（构建镜像固定 `17.0.20` / `3.9.16`），默认通过源码目录的 `.mvn/maven-settings.xml` 使用阿里云 Maven Central 镜像，缓存位于当前用户的 `.m2/repository`。Linux 原生脚本依赖 Bash、`flock`、`setsid`、`curl`、`ps` 和 `/proc`；Windows 使用同名动作的 `./service.ps1`（原生支持 `local` 与 `test`）。

```bash
bash service.sh install
bash service.sh verify
bash service.sh build production
bash service.sh run local
```

- 前台 `run` 按 Ctrl+C 停止；后台管理使用 `start`、`status`、`logs`（Ctrl+C 仅退出跟踪）、`restart` 与 `stop`。
- 后台启动校验实际监听进程与 `/health`；停止前核验 PID、启动时间、工作目录与进程标记，身份不符时保留现场记录供排查，绝不按端口误杀未知进程。
- `install` 编译主程序与测试；`verify` 运行平台契约与 Maven 测试；`build production` 强制打包并跳过测试，输出 `dist/app.jar`、`startup.json` 与运行说明；停服后执行 `clean` 仅清理 `target/` 与 `dist/`，保留配置、日志与运行记录。
- 在 `local` 和 `test` 环境下，`run`、`start`、`restart` 会复用匹配的 JAR；仅当源码、资源、POM 或 Maven 配置变更，或 JAR 缺失/被替换时才重新打包。仅修改 `.env.local` 无需重新打包，执行 `restart local` 即可生效。

## 配置与健康探针

环境配置在 `startup.json` 中声明（开发样例见 `.env.example`），命令与进程 `APP_ENV` 须保持一致，按“进程显式值 > 当前环境私有文件 > 声明安全默认值”优先级生效；生产环境只读取进程注入或显式指定的 `APP_ENV_FILE`，私有文件不得提交或打包。

`GET /health` 返回 HTTP `200` 与 `{"status":"UP"}`；`local` 与 `test` 额外附带 `X-App-Project`、`X-App-Env`、`X-App-Service` 诊断头用于匹配开发实例（生产不发送）。`test` 与 `production` 环境下示例端点与文档端点均返回 `404`。

## Linux 生产运行与容器

正式原生交付包包含 `app.jar`、入口脚本与生产默认配置。目标机只需 Java 17 运行时与基础系统工具，无需安装 Maven。在源码目录执行首条命令会先编译，在交付包目录则直接复用已有 JAR：

```bash
bash service.sh install production
bash service.sh check production
bash service.sh run production   # 后台运行改用 bash service.sh start production
```

容器镜像在多阶段构建中固定 JDK 与 Maven 版本，最终运行层仅保留 JRE、配置检查脚本与可执行 JAR。容器预检可执行 `docker compose run --rm --no-deps app check`。版本升级前保留旧目录与外置配置；若新版本异常，使用新版本的 `stop` 停服，切回旧目录与配置重新启动并核验 `/health`。
