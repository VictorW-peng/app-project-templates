# Windows 原生运维

在工程目录用 PowerShell 5.1 或 7 运行根入口。此目录只存内部实现和控制测试。Linux 与正式发布见 [交付指南](../../docs/delivery.md)。

## 源码向导

独立 Git 源码可用 `./service.ps1 setup local` 准备 IDE 配置和依赖，用 `./service.ps1 update local` 同步新增配置项并按需更新依赖（保留 JAR 复用），或直接 `./service.ps1 start local`（三套环境文件齐全且无待完成标记时仅做安全补齐与校验）。本地向导另需 PATH 上的 Python 3.13。使用外部文件或已装配项目时，按[工程说明](../../README.md#独立源码首次运行)选择入口。

## 安装与运行

```powershell
.\service.ps1 install
.\service.ps1 verify
.\service.ps1 build production
.\service.ps1 run local
```

`run` 前台运行，Ctrl+C 停服。`run`、`start` 和 `restart` 核对构建输入、JAR 与 `.runtime/windows/jar-build` 中的记录，命中时显示 `Reusing unchanged application JAR.`。改代码或运行配置后用 `restart local`。要强制打包，停服后执行 `build`。

后台管理用下列命令。启动完成后显示实际监听 PID，`logs` 跟随最近 100 行，Ctrl+C 只退出查看。

```powershell
.\service.ps1 start test
.\service.ps1 status
.\service.ps1 logs
.\service.ps1 restart local
.\service.ps1 stop
.\service.ps1 clean
```

只允许 local 和 test 原生启停，production 仅可作本机构建参数。进程值优先于服务自己的当前环境文件和声明安全默认。请勿把凭据写进工程。

需要 JDK 17 和 Maven 3.9.x（构建镜像钉 17.0.20 / 3.9.16），保持项目 .mvn/maven-settings.xml 及现有工具链校验。build 跳过测试，须单独 verify。

## 进程排查与清理

进程记录、锁和后台日志位于 `.runtime/windows/`。工作进程用专属 Job Object 管理子进程树，停止前验证工作目录、创建时间、可执行路径和随机标记。归属异常则保留状态供排查，禁止按端口或进程名结束服务。

安装、构建、验证和清理前先停服务。遇到旧版本记录，先回到原版本安全停服。清理仅移除本工程定义的构建与测试输出，保留配置、日志和依赖。验证结果按系统分别记录。
