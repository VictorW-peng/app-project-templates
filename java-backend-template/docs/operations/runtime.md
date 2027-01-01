# Java 后端运行说明

## 运行前提

- 使用 Java 17。Linux 原生脚本依赖 Bash、flock、setsid、ps、curl 和 /proc。源码构建还需 JDK 17、Maven 3.9.x 和可用的阿里云 Maven Central 镜像或本地缓存。源码安装会打包一次。local、test 的准备和启动按构建输入复用 JAR，每次重新读取运行配置。清理 target 后若要先执行只读 `check`，用 `build` 恢复制品。
- 配置项由 `startup.json` 声明（开发样例见 `.env.example`），命令与进程 `APP_ENV` 须保持一致，按“进程显式值 > 当前环境私有文件 > 声明安全默认值”生效；生产环境只读取进程注入或显式指定的 `APP_ENV_FILE`，私有文件不得提交或打包。
- `APP_ENV=production`。生产声明默认监听 0.0.0.0:15011，可通过 `SERVER_HOST`、`SERVER_PORT` 指定生产对外监听 0.0.0.0 和端口。避免额外激活 Spring profile。context-path 固定为 `/api`。
- 注入 `DATABASE_HOST`、`DATABASE_PORT`、`DATABASE_NAME`、`DATABASE_SSL_MODE`、`DATABASE_USERNAME`、`DATABASE_PASSWORD` 和高熵 `TOKEN_SECRET`。轮换签名密钥会使现有登录失效。`CACHE_TYPE` 在 `local` 默认 `database`，`test` 和 `production` 默认 `redis`。使用 Redis 时提供 `REDIS_HOST`、`REDIS_PORT` 和 `REDIS_PASSWORD`。`CACHE_KEY_PREFIX` 按应用与环境隔离。
- Oracle 扩展库默认关闭，启用时提供 `ORACLE_DATABASE_URL`、`ORACLE_DATABASE_USERNAME` 和 `ORACLE_DATABASE_PASSWORD`。未接入 Python 服务时保持 `PYTHON_SERVICE_ENABLED=false`，启用时提供实际地址和共享令牌。
- 原生生产启动前，将 `APP_UPLOAD_DIR` 指向已创建并允许服务用户写入的外置绝对路径。切换版本时复用同一目录，提前验证备份和恢复。镜像使用 UID/GID 10001:10001，持久卷挂载到 `/app/data`，保留同一 Compose 项目名和卷。日志目录单独配置，存储数据不得放入构建目录。

## 网页来源与会话

- `AUTH_WEB_ORIGINS` 按逗号分隔精确来源，禁止路径、尾斜线或通配符。仅 `local` 默认允许 `http://127.0.0.1:15010` 和 `http://localhost:15010`。`test` 显式提供实际来源，`production` 必须使用 HTTPS。装配器写入的来源按目标项目复核。
- Cookie 名为 `app_session_<APP_NAME>_<APP_ENV>`。`AUTH_COOKIE_PATH` 默认 `/api`。例如 `PUBLIC_PATH=/orders/` 时设置 `/orders/api`，同源代理将 `/orders/api/auth/me` 转到 `/api/auth/me`。保留 Origin、X-App-Client、Cookie、Set-Cookie、Authorization 与 X-Request-ID，仅信任受控代理的转发头。
- `TOKEN_EXPIRE_MINUTES` 默认 4320 分钟，仅影响新登录。Cookie 和 Bearer 均不续期。生产 Cookie 强制 Secure。`AUTH_COOKIE_PERSISTENT` 默认 true，共享终端可设 false 省略 Max-Age 与 Expires，交接仍须主动退出。

## 可选芯境部署

默认 `AUTH_LOGIN_MODE=local` 无需公钥。选装时设 `AUTH_LOGIN_MODE=xinjing`，核对身份表、首管绑定或 `XJ_LOCAL_MEMBER_IDS` 保留的首管通道。启用入口时，部署方通过外部 Compose 覆盖文件或受管配置将当前应用、当前环境的 RSA 公钥文件**只读挂载**到容器内。标准 Compose 只传递变量，不提供公钥文件。把 `XJ_PUBLIC_KEY_FILE` 设为容器内绝对路径，确认运行用户 10001 可读，独立于可写的 `/app/data`。原生部署使用服务用户可读的只读路径。仅部署 X.509 `PUBLIC KEY` PEM，不打包密钥。

Windows、Linux 和容器的 `check` 校验启动配置。开启首跳时检查公钥路径指向普通文件，并校验 `XJ_KID`、`XJ_AUDIENCE`、`XJ_RESOURCE_CODE` 与首访策略。Spring 启动时读取并解析公钥。上线另验签发方、环境、基础角色与首管通道。

Java 对请求行和全部请求头共设 32 KiB 上限。该上限作用于所有请求，部署前结合并发评估内存。代理的单行缓冲与应用的合计上限分别验收，使用最长 8192 字符票据、实际站点前缀、常规头和已有 Cookie 复验。代理及应用均不得记录首跳原始地址和查询串。

回退时先关闭 `XJ_ENTRY_ENABLED`，保留 `AUTH_LOGIN_MODE=xinjing` 和本地登录限制。保留原成员、关联、权限和审计，不重授角色。关闭入口不会撤销已签发的会话。

## 原生包和源码

按正式包 `deploy/source/README.md` 操作。受控 PostgreSQL 在启动前核准 `DATABASE_TARGET_FILE`，经审批执行所需的 `db-migrate` 和首次 `admin-init`，再用 `db-validate` 确认版本和首管。绑定后的开发专库默认 `auto`，测试和生产默认 `validate`。外管库与 Oracle 由 DBA 准备。

```bash
bash service.sh install production
bash service.sh check production
bash service.sh run production
```

源码安装解析五个模块并生成 `app-server/target/<app-name>.jar`（模板默认 `java-backend-template.jar`）。正式原生包直接使用 `app.jar`，无需 Maven。预检核对配置、Java、JAR 和目录权限，不访问业务库。后台启动用 `bash service.sh start production`，管理命令为 `status`、`logs`、`restart production` 和 `stop`。

## 镜像与验收

开发 Compose 选用 development 阶段，设置 APP_ENV=local、APP_CONTAINER=1、SERVER_HOST=0.0.0.0，端口仅发布到宿主回环。只挂本组件 .env.local 到 /run/config/local.env 并以 APP_ENV_FILE 选中。仅文件给出的数据库回环地址转换为 host.docker.internal，显式进程值优先，空值会阻断启动。常驻目标目录 /app/.startup/targets 只读，首次核准与重绑在专用短动作中另加 -f compose.prepare.yaml。实际容器路由须单独核准。

容器选择 Redis 时须提供容器内可达的地址和凭据。

在源码目录按实际应用名使用镜像标签 `<app-name>:local`，模板示例为 `docker build -t java-backend-template:local .`。构建不需要数据库、Git 或预编译 JAR。源码 `compose.yaml` 使用 `production`，固定容器监听 `0.0.0.0:15011`，默认映射宿主回环，宿主映射端口可单独调整。注入生产配置，受控库只读挂载已绑定的 `production.json` 后执行 `docker compose run --rm --no-deps app check` 和 `docker compose up -d --build`。正式部署使用版本包内的 Compose 和部署脚本。

分别检查 `/api/actuator/health/liveness` 与 `/api/actuator/health/readiness`。前者仅代表进程存活，后者要求数据库与所选缓存可用。就绪后复验登录、权限和上传文件。在切换前保留旧目录与配置。失败时停止本次实例，确认数据库兼容后恢复旧版本，再查就绪与文件持久性。脚本不建库，不自动回滚业务数据。版本化部署与首管见随包 dba-review/README.md 或源码 docs/startup.md。
