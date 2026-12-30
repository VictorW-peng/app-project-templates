Status: ready-for-agent
Blocked by: None

# 两套 Java 模板的启动与构建

按[规格](../spec.md)分别接入 PowerShell 和 Bash 的源码入口，复用信息只保存在各自忽略的运行目录。回归比较打包次数、产物、配置重读和失败后重试，核对显式构建及服务启动行为。

## Comments

2026-12-30，两套模板已完成 PowerShell 和 Bash 接入。Windows 离线 `verify` 均通过，隔离实包验证了变更、删除、重复启动与配置重读。WSL CentOS10 用替身检查原名和初始化器改名后的两个工程。覆盖范围与限制见[应用后端状态](../../../java-backend-template/docs/STATUS.md)和[独立服务状态](../../../java-service-template/docs/STATUS.md)。
