# Linux 原生包运维

将每个版本解压到独立目录，在包含 service.sh 和 release.json 的目录执行命令。核对 release.json 中的应用、版本及模板来源。使用普通服务账户，确保该目录可创建 .runtime，具备 Bash、flock、setsid、ps、curl、awk 和 GNU 核心工具。

需要 Python 3.13 和 uv。默认端口 15012，探针 `/health/readiness`。注入数据库连接字段和实际 schema。调度默认开启，多实例只保留一个调度主实例，其余显式设置 `SCHEDULER_ENABLED=false`。`DEPENDENCY_MODE` 为 wheels 时使用包内 Linux x86_64 依赖，index 时需要可用依赖源。

按 `startup.json` 声明注入生产配置，或用 `APP_ENV_FILE` 指定本服务专用文件。`AUTH_WEB_ORIGINS` 必须列出精确 HTTPS 来源。凭据与核准文件不得写入交付包。先在新目录安装并离线预检。

```bash
bash service.sh install production
bash service.sh check production
```

`check` 不连库。受控 PostgreSQL 按包内 `docs/startup.md` 投递 `DATABASE_TARGET_FILE`，核对目标、权限与备份。需要迁移时经审批执行 `bash service.sh db-migrate production`，首次开通使用 `bash service.sh admin-init production`，再用 `bash service.sh db-validate production` 核实绑定、版本和首管。外管库与 Oracle 由 DBA 准备。

切换前在旧目录执行 `bash service.sh stop`，确认成功后回到新目录。

```bash
bash service.sh start production
bash service.sh status
bash service.sh logs
```

Ctrl+C 退出日志跟随。使用 systemd 时填写同目录 app.service.in 中的应用名、服务账户和绝对路径，由管理员安装单元，使用前台命令 `bash service.sh run production`，不要重复启动后台实例。

若启动或业务检查失败，保留脱敏日志并用当前版本入口安全停服。身份不明时先排查进程记录。确认旧版本兼容现有结构后再恢复上一版目录和外置配置，重新预检、启动并验证。否则按已演练的恢复方案处理，禁止自动降级或删除持久数据。
