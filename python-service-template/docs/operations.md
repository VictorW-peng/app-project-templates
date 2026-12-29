# Python 服务运行说明

## 开发和配置

使用 Python 3.13 和 uv。Linux 还需 Bash、flock、setsid、curl、ps 和可读的 /proc。依赖锁与索引由 uv.lock、uv.toml 固定，开发环境默认 .venv/。Windows 使用 [PowerShell 指南](../scripts/windows/README.md) 中的 .venv-windows/。SERVICE_VENV 可指定当前系统专用环境的绝对路径。

配置随 `startup.json` 声明。开发可复制 `.env.example` 到 `.env.local`。命令与进程 `APP_ENV` 必须一致。显式进程值优先，其次为组件当前环境文件、声明中的安全默认。生产只读显式指定的 `APP_ENV_FILE` 或纯进程注入。UTF-8 文件使用逐行字面量赋值，保留特殊字符，重复键、未闭合引号和文件内选择器会阻断启动。私有文件不得提交或打包。

```bash
bash service.sh install http
bash service.sh verify
bash service.sh run local
# 结束前台调试后再启动后台
bash service.sh start test
bash service.sh status
bash service.sh logs
# Ctrl+C 退出日志跟随后继续
bash service.sh restart local
bash service.sh stop
bash service.sh build production
bash service.sh clean
```

Windows 用 `.\service.ps1` 替换 `bash service.sh`。状态、日志及身份记录在 .runtime/，Windows 单独使用 .runtime/windows/。启动检查实际监听进程与 /health，停止时核对目录、进程创建时间和标记。身份异常时保留现场，不按端口终止。clean 保留配置、环境与日志。

升级后首次使用先执行 install。安装在本机虚拟环境内保留受控依赖输入的副本，后续逐项比对。Linux 需要 cmp。旧版安装回执不再使用。

## CLI

停止 HTTP 后执行 `bash service.sh install cli` 和 `bash service.sh verify`，CLI 模式跳过 HTTP 专项测试。运行 `bash service.sh cli test` 或 `.\service.ps1 cli test` 执行 check-config，检查配置即退出，不监听端口。恢复 HTTP 需重新 install http。

## 交付

本地 build 仅检查依赖并组装 Linux 源码归档，包含`startup.json`，排除测试、开发工具、本机覆盖与 wheels。源码和正式原生包均需目标机具备 Python 3.13、uv、受控依赖源和系统工具。HTTP 包依次执行 `bash service.sh install production http`、`bash service.sh check production`，随后选用 `bash service.sh run production` 或 `bash service.sh start production`。一次性任务使用 `bash service.sh install production cli` 和 `bash service.sh cli production`。

Docker 默认目标 http 监听 0.0.0.0:15014，本地 Compose 仅映射宿主回环。独立构建 `docker build --target cli -t python-service:cli .` 后使用 `docker run --rm --network none python-service:cli`。CLI 镜像仅带核心运行依赖，使用退出码判断成功，无端口、健康检查或自动重启。

按标签生成正式原生包、导出镜像、演练回退的步骤见 [交付说明](delivery.md)。切换入口前，先使用旧版本脚本核对并停止原来托管的实例。保留旧版本配置与程序目录以便恢复。

开发和测试的 /health 以 X-App-Project、X-App-Env、X-App-Service 标识项目、环境和模板，生产不发送。探针只用于匹配开发实例，不授予停服或业务权限。
