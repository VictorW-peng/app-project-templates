# Python 服务运行与构建

## 环境

SERVICE_ENV 仅 local、test、production，默认 local；SERVICE_HOST 默认 127.0.0.1，SERVICE_PORT 默认 18083，SERVICE_LOG_LEVEL 默认 info。生产必须显式注入 SERVICE_ENV=production。敏感配置未来按模块加入，由环境注入。

本地 start/restart 接受 local、test，固定回环监听；读取 `.env.local` 支持的非敏感键，进程环境优先。直接运行 Python 不会读取 dotenv，由调用者注入环境。

CLI 模式：install.sh cli 只安装核心与开发依赖；check-config 只验证配置，不启动服务。HTTP 模式：install.sh http 增加 http extra。切换模式先停止 HTTP 服务再重新安装；verify 在 CLI 环境跳过 HTTP 契约测试，正式维护基线须运行 HTTP 模式的完整检查。

## 本地生命周期

使用根 start.sh local、restart.sh local、stop.sh。脚本在 `.runtime/` 保存日志和 PID/启动时间/随机标记，通过 Linux /proc、进程目录与会话核验身份。身份不符拒绝发送信号；优雅停止超时保留进程与记录。启动等待 /health 就绪，失败时查看日志再调用 stop.sh，不直接杀进程。

依赖安装和构建要求服务已停止。SERVICE_VENV 可指定当前 Linux 的绝对虚拟环境路径；脚本用 pyproject.toml、uv.lock、uv.toml 摘要验证安装来源。不要将其他系统的虚拟环境放到该路径。安装收据不是完整文件防篡改证明。

## 构建和生产

执行 build.sh production，只检查已安装依赖与锁一致性，不运行测试；白名单运行源码归档生成在 dist，排除 tests/ 和 windows/tests/，SHA256SUMS 可用 `sha256sum -c SHA256SUMS` 校验。归档含 HTTP 可选依赖的锁定元数据，不含 wheels；目标环境需按 uv.toml 访问依赖源或由单独交付流程提供依赖。

build 的 local/test/production 参数只校验环境名称，不写入真实运行配置；归档相同，实际环境由启动时的 SERVICE_ENV 决定。

解压源码后在目标 Linux 执行 install.sh http；服务管理器设置工作目录为项目目录、PYTHONPATH 为 `<项目目录>/src`、SERVICE_ENV=production 等环境，并以前台 `<虚拟环境>/bin/python -m service_app serve` 作为 ExecStart。这是部署配置示意；本仓库不安装 systemd、代理或容器，不写外部发布目录。

健康检查只表示进程存活，没有数据库、缓存或业务就绪验证。新增正式业务先落实认证及依赖，再验证真实环境、升级与回滚。

清理使用 `bash ./clean.sh`：仅删除构建产物和检查缓存，保留 `.env`、虚拟环境、运行日志和 PID 诊断；存在 PID 记录时先调用 stop.sh。清理脚本拒绝符号链接和越界目标。
