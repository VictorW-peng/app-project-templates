# Windows 原生运维

源码 `install` 同时打包本机预检需要的 JAR。`prepare`、`run`、`start` 和 `restart` 会核对构建输入和 JAR，命中时显示 `Reusing unchanged application JAR.`。只改运行配置可直接 `restart local`。要强制打包，停服后执行 `build`。`check` 仅通过 `--listener` 读取配置和检查目录，不启动 Spring、不连接数据库，缺少 JAR 时需先恢复。

在工程目录用 PowerShell 5.1 或 7 运行根入口。此目录只存内部实现和控制测试。Linux 与正式发布见 [交付指南](../../docs/delivery.md)。

独立 Git 源码可用 `./service.ps1 setup local` 准备 IDE 配置和依赖，用 `./service.ps1 update local` 同步新增配置项并按需更新依赖（不连库、保留 JAR 复用、不重跑首次 `prepare`），或直接 `./service.ps1 start local`（已有三套环境文件时仅做安全补齐与校验）。本地向导另需 PATH 上的 Python 3.13。使用外部文件或已装配项目时，按[工程说明](../../README.md#独立源码首次运行)选择入口。

以下是分步操作命令。

```powershell
.\service.ps1 install
.\service.ps1 check local
.\service.ps1 prepare local
.\service.ps1 verify
.\service.ps1 build production
.\service.ps1 run local
```

安装完成后在 `.runtime/windows/maven-inputs` 保存项目的公开 Maven 输入快照。`check` 只读比对主工程、五模块 POM 与项目 Maven 配置。缺少收据、输入变化或链接时停止，确认来源后重跑 `install`。不要把凭据写入 POM 或项目 Maven 配置。单独的 `.runtime/windows/jar-build` 记录上次成功打包的状态，删除后下次开发启动会重新打包。

当 PowerShell 输出使用 UTF-8、控制台输入仍用其他编码时，JDK 17 可能显示乱码。数据库交互命令会临时将控制台输入切换为 UTF-8，命令结束后恢复原编码，无需手动切换代码页。

`run` 前台运行，Ctrl+C 停服。后台管理用下列命令。启动完成后显示实际监听 PID，`logs` 跟随最近 100 行，Ctrl+C 只退出查看。

```powershell
.\service.ps1 start test
.\service.ps1 status
.\service.ps1 logs
.\service.ps1 restart local
.\service.ps1 stop
.\service.ps1 clean
```

只允许 local 和 test 原生启停，production 仅可作本机构建参数。环境变量优先于本机覆盖和标准配置。请勿把凭据写进工程。需要 JDK 17 和 Maven 3.9.x（构建镜像钉 17.0.20 / 3.9.16），保持项目 .mvn/maven-settings.xml 及现有工具链校验。build 跳过测试，须单独 verify。

进程记录、锁和后台日志位于 `.runtime/windows/`。工作进程用专属 Job Object 管理子进程树，停止前验证工作目录、创建时间、可执行路径和随机标记。归属异常则保留状态供排查，禁止按端口或进程名结束服务。

安装、构建、验证和清理前先停服务。遇到旧版本记录，先回到原版本安全停服。清理仅移除本工程定义的构建与测试输出，保留配置、日志和依赖。验证结果按系统分别记录。
