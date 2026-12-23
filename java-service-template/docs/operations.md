# Java 服务运行与构建

## 环境

SERVICE_ENV 仅 local、test、production，默认 local；SERVICE_HOST 默认 127.0.0.1，SERVICE_PORT 默认 18084，SERVICE_LOG_LEVEL 默认 info。生产必须显式注入 SERVICE_ENV=production；也可通过 Spring 的标准配置机制指定单一 production profile。敏感配置由运行环境注入。

本地 start/restart 接受 local、test，固定回环监听；读取 `.env.local` 支持的非敏感键，进程环境优先。JAR 本身不读取 dotenv。非法或混合 Spring profile 在应用装配时拒绝。

## 本地生命周期

在源码目录使用 start.sh local、restart.sh local、stop.sh。start 构建本地 JAR，再启动单个 JVM；重复启动已有 PID 记录时拒绝重建，更新使用 restart。脚本通过 Linux /proc、PID、启动时间、工作目录、会话和随机进程标记核验身份；身份不符拒绝发送信号。停止只发送 TERM 并等待优雅关闭，超时保留进程和记录。

install.sh 解析并编译依赖和测试但不执行测试；verify.sh 运行 Maven verify 和 Shell 语法检查。仅使用本工程 .mvn/maven-settings.xml，不修改用户全局 Maven 配置。

## 构建和生产

build.sh production 生成 dist/app.jar、所选环境的 .env 文件、README.md 和 SHA256SUMS。在 dist 执行 `sha256sum -c SHA256SUMS` 校验产物。构建跳过测试编译与执行，完整检查使用 verify.sh。

build 的 local/test/production 参数只校验环境名称，不写入真实运行配置；JAR 相同，实际环境由启动时的 SERVICE_ENV 或 Spring profile 决定。

服务管理器注入 SERVICE_ENV=production、SERVICE_HOST、SERVICE_PORT 和日志级别，以前台 `java -jar app.jar` 运行；使用目标 JDK 17。此处为部署配置示意，本仓库不安装 systemd、代理或容器，不写外部发布目录。

生产只提供 /health，示例和 OpenAPI 路由不注册。健康只表示进程存活；新增正式业务须完成认证授权、真实外部依赖、升级和回滚验收。

清理使用 `bash ./clean.sh`：仅删除构建产物和检查缓存，保留 `.env`、虚拟环境、运行日志和 PID 诊断；存在 PID 记录时先调用 stop.sh。清理脚本拒绝符号链接和越界目标。
