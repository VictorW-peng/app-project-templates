# python-service-template 当前状态

更新日期：2026-11-10。

## 当前实现

- build.sh / windows/build.ps1 只构建应用产物，测试与 lint 通过 verify 或独立测试命令执行；测试源码保留在项目内，构建产物排除测试目录。local/test/production 仍按原环境语义构建。
- 本套直接复制、独立使用；完整保留本套脚本、配置、测试与 DBA 输入，公共规范按初始化指南复制并调整引用。采用公共 Python 通则，HTTP/CLI 选配、装配与错误契约由本套开发指南确定。
- 独立 Python HTTP/CLI；test/production 不注册 local 示例和文档，数据库、缓存与认证尚未接入。
- 直接维护可提交的 .env.local、.env.test、.env.production；标准配置只含默认值和占位值，不保留 example 副本。本机私有覆盖被 Git 忽略且不入包。
- Linux 与 Windows 脚本各自维护依赖和进程，test 可构建与启停，production 由外部交付流程管理。

## 最近验证

- 本轮构建/测试分离：Windows verify 16 通过、3 项 Linux 专项跳过，20 项 Windows 进程/清理契约通过；Linux verify 19 通过。两端 test 构建通过，源码归档排除 tests/ 与 windows/tests/，保留三份标准配置和 Windows 运行辅助文件，校验和检查通过。
- 以下为此前工程验证记录；当前目标环境、外部依赖及部署验收仍按实际证据另行记录。
- Windows Ruff、16 项测试通过、3 项 Linux 专项跳过；20 项 Windows 进程/清理契约通过。
- Linux verify 的 19 项测试、test 源码包、test 启动/健康/停止通过；Windows test 启停和示例 404 验证通过。
- 源码包包含三份标准配置与 windows/，排除本机覆盖和运行环境。
- 仓库 21 份标准配置均存在且未被 Git 忽略，28 个私有覆盖路径仍被忽略；源码导出选择全部标准配置，不包含私有文件。79 份 PowerShell 脚本在 5.1/7 解析通过。

## 待办与边界

- 真实业务、目标部署、Mac、回滚及 Windows CLI 独立安装仍待验收。
- 本轮构建/测试分离及此前规范整理已完成；本地提交与远程同步状态以 Git 记录为准。旧公司传输包保持原样；仓库改名和交付边界见 [仓库入口](../../README.md)。
