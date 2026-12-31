# Python 服务运行说明

## 本地开发与配置

本工程使用 Python 3.13 与 uv，依赖锁与源配置由 `uv.lock`、`uv.toml` 维护。Linux 原生脚本另需 Bash、`flock`、`setsid`、`curl`、`ps`、`cmp` 与可读的 `/proc`，默认虚拟环境为 `.venv/`；Windows 使用 [PowerShell 指南](../scripts/windows/README.md) 中的 `.\service.ps1` 与 `.venv-windows/`（可通过 `SERVICE_VENV` 指定当前系统专用虚拟环境的绝对路径）。

环境配置在 `startup.json` 中声明（开发样例见 `.env.example`），命令与进程 `APP_ENV` 须保持一致，按“进程显式值 > 当前环境私有文件 > 声明安全默认值”优先级生效；生产环境只读取进程注入或显式指定的 `APP_ENV_FILE`，私有文件不得提交或打包。

```bash
bash service.sh install http
bash service.sh verify
bash service.sh run local
# 结束前台调试后再使用后台命令
bash service.sh start test
bash service.sh status
bash service.sh logs
# Ctrl+C 仅退出日志跟踪
bash service.sh restart local
bash service.sh stop
bash service.sh build production
bash service.sh clean
```

- `install` 会在本机虚拟环境内保存受控依赖输入快照供后续校验；运行状态、日志与 PID 记录存放在 `.runtime/`（Windows 为 `.runtime/windows/`）。
- 启动会核验实际监听进程与 `/health`，停止时核对工作目录、进程启动时间与身份标记；身份异常时保留现场供排查，绝不按端口误杀。`clean` 仅清理构建与检查缓存，保留配置、虚拟环境与日志。
- `local` 与 `test` 的 `/health` 会附带 `X-App-Project`、`X-App-Env`、`X-App-Service` 诊断头（生产不发送），仅用于匹配开发实例。

## CLI 模式

停止 HTTP 实例后可执行 `bash service.sh install cli` 与 `bash service.sh verify`（CLI 模式自动跳过 HTTP 专项测试）。运行 `bash service.sh cli test`（Windows 为 `.\service.ps1 cli test`）会执行 `check-config` 校验配置后直接退出，不监听端口；恢复 HTTP 服务需重新执行 `install http`。

## 生产运行与容器交付

本地 `build` 校验依赖状态并组装 Linux 源码归档（包含 `startup.json`，排除测试、开发工具、私有配置与 wheels）。使用源码或正式原生包部署时，目标机需具备 Python 3.13、uv、受控依赖源与基础系统工具：

- **HTTP 服务**：依次执行 `bash service.sh install production http`、`bash service.sh check production`，再选择 `run production` 或 `start production`；
- **CLI 任务**：执行 `bash service.sh install production cli` 与 `bash service.sh cli production`。

Docker 默认 `http` 阶段监听 `0.0.0.0:15014`，本地 Compose 仅映射宿主回环。独立 CLI 镜像可通过 `docker build --target cli -t python-service:cli .` 构建，并以 `docker run --rm --network none python-service:cli` 运行（仅带核心依赖、以退出码判断结果，无端口或健康检查）。正式标签发布与回退流程见 [交付说明](delivery.md)。
