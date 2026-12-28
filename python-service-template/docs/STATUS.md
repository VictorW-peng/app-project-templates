# Python 独立服务状态

更新于 2026-12-23。

## 当前实现

- 2026-12-28，启动声明 v1 标记本模板无需数据库和首管。独立服务不继承应用身份配置。

- Python 3.13，依赖锁保持原版本。HTTP 模式默认监听 15014，生产仅提供 /health。CLI 独立执行 check-config。
- Windows 使用 service.ps1，Linux 使用 service.sh。原生包按清单保留源码、锁与 Linux 入口。Docker 默认构建 HTTP，另提供 CLI 目标。

## 最近验证

- Windows 隔离副本，Python 3.13.9、uv 0.9.26。通过 `.\service.ps1` 分别安装、验证 HTTP 和 CLI，并完成 production 构建。控制器契约 21 项通过，Ruff 通过。HTTP 模式 pytest 在新增两项 Linux 发布专项前通过 16 项、跳过 9 项，CLI 通过 7 项、跳过 12 项。跳过项包括 Linux、Git 发布测试、缺少 Windows 符号链接权限的用例以及 CLI 未安装的 HTTP 扩展。测试实例通过 start test、status、restart local 和 stop。restart production 遭拒后原测试实例仍健康。
- WSL CentOS 10 下，Linux 控制器契约与 Compose 配置通过。实际导出 Docker 构建上下文检查，确认仅保留必要源码、标准生产配置和依赖文件。
- Linux 隔离容器使用 Python 3.13.18、uv 0.9.26。预装本锁的依赖后，通过 `bash service.sh install`、`verify` 和 `build production`。新增两项发布专项前，HTTP 测试通过 20 项、跳过 5 项，CLI 通过 11 项、跳过 6 项。容器未装 Git，CLI 另跳过 HTTP 专项。两种 production 安装与配置检查通过。
- HTTP 与 CLI 镜像构建通过。隔离 Compose 启动后 /health 正常。无网络 CLI 容器可完成配置检查，非法配置退出 1，不含 FastAPI、Uvicorn、测试工具、端口或探针。
- WSL CentOS 10 的本地业务测试仓使用 `scripts/release.py --artifact image` 分别从 v1.0.0、v1.0.1 导出镜像包。离线导入、预检和激活通过。B 版错误配置被拒后 A 版 /health 仍可访问。正常切换到 B 版后模拟探针失败，再从 A 版目录重新激活，确认服务恢复。
- WSL CentOS 10 使用 Git 2.52.0 单独运行 7 项 Linux 发布契约，全部通过。从临时业务仓的 v1.0.0 标签生成正式 source 包（独立服务锁定源码），检查发布清单、运行入口、配置与依赖锁通过。

## 待办

尚未推送或从外部仓库拉取业务镜像，真实目标环境需单独验收。
