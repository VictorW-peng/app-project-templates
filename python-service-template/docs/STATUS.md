# 当前状态

环境 v2 使用 startup.json 和独立环境文件，支持开发探针与纯注入部署。

Windows 原生 ./service.ps1 verify 通过，控制器 21 项通过。Python 17 项通过、11 项跳过，包含 CLI、开发和生产探针及假私有文件归档排除。

待验 Linux 标签打包、镜像各层扫描、Compose 与派生组合。
