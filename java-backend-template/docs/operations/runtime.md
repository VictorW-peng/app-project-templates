# Java 后端运行说明

## 运行前提

- 使用 Java 17。Linux 原生脚本依赖 Bash、flock、setsid、ps、curl 和 /proc。源码构建还需 JDK 17.0.20、Maven 3.9.16 和可用的 Maven Central 或本地缓存。
- 配置依次采用进程变量、同环境本机覆盖、`.env.private` 和 `.env.<环境>`。按数据读取配置。正式包只带生产默认值，真实配置由进程环境或只读挂载提供。不得把密码写入 JDBC 地址或命令参数。
- `APP_ENV=production`。原生默认监听 127.0.0.1:15011，可通过 `SERVER_ADDRESS`、`SERVER_PORT` 指定生产对外监听 0.0.0.0 和端口。避免额外激活 Spring profile。context-path 固定为 `/api`。
- 注入 `DATABASE_URL`、`DATABASE_USERNAME`、`DATABASE_PASSWORD` 和 `TOKEN_SECRET`。默认 `CACHE_TYPE=redis`，准备 `REDIS_HOST`、`REDIS_PORT` 和 `REDIS_PASSWORD`。选用 `database` 时须由 DBA 预建缓存表。Oracle 默认关闭，启用时配置 ORACLE_DATABASE_URL、ORACLE_DATABASE_USERNAME 和 ORACLE_DATABASE_PASSWORD。三套标准配置保留兼容外部 worker 的开关，未使用时显式设 `PYTHON_SERVICE_ENABLED=false`，启用时提供实际地址和共享令牌。
- 原生生产启动前，将 `APP_UPLOAD_DIR` 指向已创建并允许服务用户写入的外置绝对路径。切换版本时复用同一目录，提前验证备份和恢复。镜像使用 UID/GID 10001:10001，持久卷挂载到 `/app/data`，保留同一 Compose 项目名和卷。日志目录单独配置，存储数据不得放入构建目录。

## 原生包和源码

```bash
bash service.sh install production
bash service.sh check production
bash service.sh run production
```

在源码目录，第一条命令解析五个模块的依赖并生成可执行的 `platform-server/target/java-backend-template.jar`。解压正式原生包后直接使用 `app.jar`，无需 Maven。预检核对配置、Java、JAR 和目录权限，不访问业务库。后台启动用 `bash service.sh start production`，检查 `status`、`logs`，再按需 `restart production` 或 `stop`。

## 镜像与验收

在源码目录可执行 `docker build -t java-backend-template:local .`，Dockerfile 按指定版本组合 Maven 和 JDK，先处理 POM 再编译应用。构建不需要数据库、Git 或已构建的 JAR。仅在注入获准配置后执行 `docker compose run --rm --no-deps app check` 和 `docker compose up -d --build`。本地 Compose 默认不接入外部 Python worker，固定容器监听 0.0.0.0:15011，仅映射宿主回环。正式部署使用版本包内的 Compose 和部署脚本。

分别检查 `/api/actuator/health/liveness` 与 `/api/actuator/health/readiness`。前者仅代表进程存活，后者要求数据库与所选缓存可用。就绪后复验登录、权限和上传文件。在切换前保留旧目录与配置，失败时停止本次实例并恢复旧版本，再查就绪与文件持久性。脚本不建库、不迁移、不改写种子或回滚业务数据。
