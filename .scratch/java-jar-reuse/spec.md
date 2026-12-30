Status: ready-for-agent

# Java 源码启动按需打包

Java 应用后端和独立服务在本地开发与测试环境重复启动时，复用上次成功打包且仍匹配当前工程的 JAR，减少等待。两套模板单独派生后行为一致。

1. Windows、Linux 的 run、start、restart 以及后端 prepare 在输入和 JAR 均未变化时跳过 Maven package。后端首次 install 生成的 JAR 可连续用于 prepare 和启动。每次仍读取运行配置，检查工具链、进程归属和就绪状态。
2. 主源码、资源、模块 POM 或工程 Maven 配置有增删改，JAR 遗失或被替换，复用记录缺失或失效时，重新打包。后端原有依赖安装检查优先，POM 或 settings 变化须先 install。仅修改运行环境、日志、测试文件不触发打包。
3. 只在成功打包后保存本机记录。构建失败不能启动旧包，删除的资源不应残留在新包中。显式 build 仍执行打包，verify、生产交付及现有运行进程的处理规则不变。

## Comments

2026-12-30，双端实现与验证结果见[启动与构建任务](issues/01-launch.md)。
