# 第六批容器验收 · 两端开发 Compose 入口

初始化器开发组合使用公开 `.env.local` 与运行时覆盖。原 Java 容器检查 production，原生 local 又仅允许回环地址。Python 容器固定预检 production。应用的生产限制和原生启停规则均需保留。

## 最小设计与验收

两端只共享原有运行依赖、非特权用户和健康检查。初始化器 dev 显式选 development，固定 local 并在容器内监听 0.0.0.0。宿主仅发布到 127.0.0.1。末尾 runtime 继续使用原生产入口。公开默认由 Compose 读取，真实连接和凭据在运行时覆盖，开发配置不进入生产镜像。

- [x] 单独验证 Java 原生、开发容器、生产的地址、环境及凭据校验。
- [x] 验证 Python 两种入口、真实配置预检、驱动解析和错误配置拒绝。
- [x] 在 CentOS 10 做脚本自验，检查 Dockerfile、构建允许清单和发布输入。
- [x] 平台以配对提交实测两端开发组合、镜像构建、端口映射、健康探针及 PostgreSQL 登录，见[第六批验收](../review.md)。

## 2026-12-27 离线验证与自审

1. 原 Java 生产脚本在受控环境传入 local 时返回 `Conflicting APP_ENV or Spring environment.`，只改成本地校验仍报 `Invalid SERVER_ADDRESS.`。Python 同一 local 输入执行 `scripts/check_config.py production` 退出 1，改为 `local` 返回 0.0.0.0 和 15012。先加入口回归，两侧均以缺少独立入口退出 127。
2. 在 [Java](../../../java-backend-template/docs/operations/runtime.md#镜像与验收) 和 [Python](../../../python-backend-template/docs/guide.md#6-容器与发布) 的 Dockerfile 将开发与生产做成同级阶段，各自只复制自己的入口。开发入口均为 `deploy/development/container.sh`，两份 `.dockerignore` 只新增这一条放行。原生发布会复制整个 `scripts/linux`，因此开发脚本独立放在 `deploy/development`，未改生产预检或发布脚本。
3. WSL CentOS 10 在两端分别运行 `bash tests/ops/service-contract.sh`，Java 另跑 `bash tests/runtime-contract.sh`，均通过。对两端 service.sh、Linux 脚本和控制脚本运行 bash -n，对 Python 两个容器入口另跑 sh -n。启动命令使用临时替身。Java 覆盖真实公开 .env.local 加运行时覆盖、数据库缓存与 Redis、原生 local 仅回环、开发 local 仅容器地址、拒绝冲突 profile、占位凭据和缺少 Redis 密码。Python 验证两侧启动前按各自环境预检、监听参数、拒绝空连接及默认占位值。测试读取 Windows 工作树的 .dockerignore 时去掉行尾 CR。
4. Windows 既有 Python 3.13 环境，`python -B -m pytest -q -p no:cacheprovider tests-template tests/unit/test_config.py tests/unit/test_config_validation.py tests/unit/test_migration_delivery_contract.py` 共 43 项通过。另用公开环境值与隔离的占位测试地址调用真实 check_config，验证 local 预检、local 与 production 互斥、无效驱动、生产来源与生产口令检查。禁用 socket 连接后导入 app.main，确认 local 装配、0.0.0.0:15012 和就绪路由，未运行生命周期。
5. 检查两端 Dockerfile 本地 COPY 源、runtime 末阶段、非特权用户、健康检查、发布脚本输入、变更文档链接和 git diff --check。已交接初始化器对齐开发入口路径，以及运行时覆盖数据库、令牌、缓存及来源。未运行 Docker、真实服务、数据库或完整构建。
