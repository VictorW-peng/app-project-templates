# Java 后端运行说明

## 运行前提

- 使用 Java 17。Linux 原生脚本依赖 Bash、flock、setsid、ps、curl 和 /proc。源码构建还需 JDK 17、Maven 3.9.x 和可用的阿里云 Maven Central 镜像或本地缓存。源码安装会打包一次。local、test 的准备和启动按构建输入复用 JAR，每次重新读取运行配置。清理 target 后若要先执行只读 `check`，用 `build` 恢复制品。
- 配置随 `startup.json` 声明。开发可复制 `.env.example` 到 `.env.local`。命令与进程 `APP_ENV` 必须一致。显式进程值优先，其次为组件当前环境文件、声明中的安全默认。生产只读显式指定的 `APP_ENV_FILE` 或纯进程注入。UTF-8 文件使用逐行字面量赋值，保留特殊字符，重复键、未闭合引号和文件内选择器会阻断启动。私有文件不得提交或打包。
- `APP_ENV=production`。生产声明默认监听 0.0.0.0:15011，可通过 `SERVER_HOST`、`SERVER_PORT` 指定生产对外监听 0.0.0.0 和端口。避免额外激活 Spring profile。context-path 固定为 `/api`。
- 注入 `DATABASE_HOST`、`DATABASE_PORT`、`DATABASE_NAME`、`DATABASE_SSL_MODE`、`DATABASE_USERNAME`、`DATABASE_PASSWORD` 和 `TOKEN_SECRET`。默认 `CACHE_TYPE=redis`，准备 `REDIS_HOST`、`REDIS_PORT` 和 `REDIS_PASSWORD`。新版受控迁移包含缓存表，外管需另行准备。Oracle 默认关闭，启用时配置 ORACLE_DATABASE_URL、ORACLE_DATABASE_USERNAME 和 ORACLE_DATABASE_PASSWORD。`startup.json` 与 `.env.example`保留兼容外部 worker 的开关，未使用时显式设 `PYTHON_SERVICE_ENABLED=false`，启用时提供实际地址和共享令牌。
- 按[独立网页配置](../project-guide.md#独立网页的本地登录)注入 AUTH_WEB_ORIGINS 和浏览器可见的 API 路径。生产模板不含默认来源。源码 Compose 读取宿主提供的变量，发布 Compose 支持纯注入或按需挂载 APP_ENV_FILE。Spring 启动时检查来源，脚本预检不能代替此项。
- 原生生产启动前，将 `APP_UPLOAD_DIR` 指向已创建并允许服务用户写入的外置绝对路径。切换版本时复用同一目录，提前验证备份和恢复。镜像使用 UID/GID 10001:10001，持久卷挂载到 `/app/data`，保留同一 Compose 项目名和卷。日志目录单独配置，存储数据不得放入构建目录。

## 可选芯境部署

默认 `AUTH_LOGIN_MODE=local` 无需公钥。选装时按[入口与成员关联](../api.md#可选芯境入口与成员关联)配置并准备首管通道。启用入口时，部署方通过外部 Compose 覆盖文件或受管配置将当前应用、当前环境的 RSA 公钥文件**只读挂载**到容器内。标准 Compose 只传递变量，不提供公钥文件。把 `XJ_PUBLIC_KEY_FILE` 设为容器内绝对路径，确认运行用户 10001 可读，独立于可写的 `/app/data`。原生部署使用服务用户可读的只读路径。仅部署 X.509 `PUBLIC KEY` PEM，不打包密钥。

Windows 脚本和 Linux、容器 `check` 的基础检查不核验芯境文件或首管权限。Spring 在启动时检查模式与必填配置，启用入口时读取并解析公钥。文件缺失、不可读或格式错误会导致启动失败。启动成功后仍须验证签发方和环境匹配、基础角色权限与首管通道。

Java 对请求行和全部请求头共设 32 KiB 上限。该上限作用于所有请求，部署前结合并发评估内存。代理的单行缓冲与应用的合计上限分别验收，使用最长 8192 字符票据、实际站点前缀、常规头和已有 Cookie 复验。代理及应用均不得记录首跳原始地址和查询串。

## 原生包和源码

```bash
bash service.sh install production
bash service.sh check production
bash service.sh run production
```

在源码目录，第一条命令解析五个模块的依赖并生成可执行的 `app-server/target/java-backend-template.jar`。解压正式原生包后直接使用 `app.jar`，无需 Maven。预检核对配置、Java、JAR 和目录权限，不访问业务库。后台启动用 `bash service.sh start production`，检查 `status`、`logs`，再按需 `restart production` 或 `stop`。

## 镜像与验收

开发 Compose 选用 development 阶段，设置 APP_ENV=local、APP_CONTAINER=1、SERVER_HOST=0.0.0.0，端口仅发布到宿主回环。只挂本组件 .env.local 到 /run/config/local.env 并以 APP_ENV_FILE 选中。仅文件给出的数据库回环地址转换为 host.docker.internal，显式进程值优先，空值会阻断启动。常驻目标目录 /app/.startup/targets 只读，首次核准与重绑在专用短动作中另加 -f compose.prepare.yaml。实际容器路由须单独核准。

开发默认数据库缓存。选 Redis 时另提供容器可达的 Redis 地址和凭据。Java 登录签名需要 TOKEN_SECRET。

在源码目录可执行 `docker build -t java-backend-template:local .`，Dockerfile 按指定版本组合 Maven 和 JDK，先处理 POM 再编译应用。构建不需要数据库、Git 或已构建的 JAR。仅在注入获准配置后执行 `docker compose run --rm --no-deps app check` 和 `docker compose up -d --build`。本地 Compose 默认不接入外部 Python worker，固定容器监听 0.0.0.0:15011，仅映射宿主回环。正式部署使用版本包内的 Compose 和部署脚本。

分别检查 `/api/actuator/health/liveness` 与 `/api/actuator/health/readiness`。前者仅代表进程存活，后者要求数据库与所选缓存可用。就绪后复验登录、权限和上传文件。在切换前保留旧目录与配置，失败时停止本次实例并恢复旧版本，再查就绪与文件持久性。脚本不建库，不自动回滚业务数据。版本化部署与首管见随包 dba-review/README.md 或源码 docs/startup.md。
