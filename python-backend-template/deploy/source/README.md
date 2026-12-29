# Linux 原生包运维

将每个版本解压到独立目录，在包含 service.sh 和 release.json 的目录执行命令。核对 release.json 中的应用、版本及模板来源。使用普通服务账户，确保该目录可创建 .runtime，具备 Bash、flock、setsid、ps、curl、awk 和 GNU 核心工具。

需要 Python 3.13 和 uv。默认端口 15012，探针 `/health/readiness`。注入数据库分字段配置 和实际 schema，确认调度职责。`DEPENDENCY_MODE` 为 wheels 时使用包内 Linux x86_64 依赖，index 时需要可用依赖源。

检查 startup.json 声明，通过进程注入或 APP_ENV_FILE 指定本服务专用的可读文件。禁止把真实凭据写回交付包。先在新目录完成安装和预检。

```bash
bash service.sh install production
bash service.sh check production
```

切换前在旧目录执行 `bash service.sh stop`，确认成功后回到新目录。

```bash
bash service.sh start production
bash service.sh status
bash service.sh logs
```

Ctrl+C 退出日志跟随。使用 systemd 时填写同目录 app.service.in 中的应用名、服务账户和绝对路径，由管理员安装单元，使用前台命令 `bash service.sh run production`，不要重复启动后台实例。

若启动或业务检查失败，保留日志，使用当前版本入口安全停服，恢复上一版目录和外置配置，再预检、启动并验证。身份无法确认时先排查进程记录。不要删除持久数据或执行数据库迁移。
