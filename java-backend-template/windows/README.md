# Windows 原生脚本

在本程序目录使用 Windows PowerShell 5.1 或 PowerShell 7 执行；内部文件随本程序保存，不依赖仓库根脚本。工具链按本项目原有基线准备，脚本不安装全局工具、不修改全局源或执行策略。

```powershell
.\windows\install.ps1
.\windows\verify.ps1
.\windows\start.ps1 local
.\windows\restart.ps1 local
.\windows\stop.ps1
.\windows\build.ps1 production
.\windows\clean.ps1
```

本机策略阻止脚本时，可对单次调用使用 `powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\windows\install.ps1`；企业策略优先，不修改机器或用户策略。

Windows 状态与日志位于 `.runtime/windows/`。启停支持 local、test；切换环境先 restart，production 运行交外部服务管理器。进程创建时先暂停、归属专属 Windows Job Object 后恢复，停止前核对创建时间、路径与随机标记；先尝试 CTRL_BREAK，超时仅清理该 Job Object 内的进程树。身份异常时保留记录和日志，拒绝猜测归属，不按进程名或端口终止程序。

安装、构建、验证与清理遇到服务记录时会拒绝操作；Linux 或旧 Windows 服务记录通过原入口处理。clean 仅删除本程序构建/检查产物，保留配置、依赖与日志，拒绝越界路径、符号链接或目录联接。verify 包含 20 项 Windows 进程/清理契约；Linux 专项测试只在 Linux 验证，Windows 跳过项单独报告。

配置沿用既有文件和进程环境，进程变量优先。脚本不会执行 dotenv 内容，Shell 插值需改成字面量或通过环境注入。调用结束后恢复当前目录和环境变量。源码与依赖锁不因安装自动更新。

工具链为 JDK 17.0.20、Maven 3.9.16，先运行 `windows/check-toolchain.ps1` 检查。Maven 通过 mvn.cmd 定位安装目录，通过 JAVA_HOME 或 PATH 定位 JDK，使用项目 .mvn/maven-settings.xml。直接启动 Maven 的 Java 入口，路径与参数不经 cmd.exe 执行。MAVEN_ARGS/MAVEN_OPTS 按与 Linux 相同的空白分词约定传入；含空格路径的设置文件优先使用项目默认位置。

build 通过 -Dmaven.test.skip=true 跳过测试编译与执行，完整验证使用 verify。完整版后端保留 Maven spring-boot:run 日常开发方式；独立服务打包后启动 JAR。clean 删除本工程 target（独立服务还包括 dist），保留配置和日志。缺少基线工具链时明确失败，不自动下载、升级或修改机器配置。

common.ps1、project.ps1、worker.ps1、process-job.cs 为内部实现；日常只调用操作入口。Windows 安装/构建成功不代替真实依赖、目标部署或公司环境验收。
