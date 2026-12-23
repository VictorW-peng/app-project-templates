# python-react-template 当前状态

更新日期：2026-11-10。

## 当前实现

- build.sh / windows/build.ps1 只构建应用产物，测试与 lint 通过 verify 或独立测试命令执行；测试源码保留在项目内，构建产物排除测试目录。local/test/production 仍按原环境语义构建。
- 本套直接复制、独立使用；完整保留本套脚本、配置、测试与 DBA 输入，公共规范按初始化指南复制并调整引用。采用公共 Python 通则，FastAPI/SQLAlchemy 分层、数据库兼容、SQL Mapper 与初始化契约仍在本项目。
- FastAPI + React；初始化契约、数据库兼容、SQL Mapper 等专项资料保留在本项目。
- 直接维护可提交的 .env.local、.env.test、.env.production；标准配置只含默认值和占位值，不保留 example 副本。本机私有覆盖被 Git 忽略且不入包。
- Linux 与 Windows 脚本各自维护依赖和进程，test 可构建与启停，production 由外部交付流程管理。

## 最近验证

- 本轮构建/测试分离：Linux 前端完整类型、lint、样式、48 项 Node 与 99 项 Vitest 检查及 test 构建通过。Windows 前端类型、lint、样式、48 项 Node 检查与 test 构建通过；Vitest 首轮 98/99 通过，一项启动测试 5 秒超时，原超时配置下单独复跑该文件 2/2 通过，未调整超时或测试断言。后端 Windows verify 74 通过、11 项 Linux 专项跳过，Linux verify 85 通过；两端 test 构建与清单/运行依赖/SQL 保留检查通过。
- 以下为此前工程验证记录；当前目标环境、外部依赖及部署验收仍按实际证据另行记录。
- Windows 前端 lint、样式、46 项 Node 守卫、99 项 Vitest、test 构建及 test 启停通过，runtime JSON 返回 test 且无本地默认权限。
- 后端锁校验、Ruff：Windows 74 项通过、11 项 Linux 专项跳过；Linux 85 项通过。Windows test 构建收集 26 个 Linux wheels，dist/.env 与 BUILD_ENV 选择 test。
- 7 项初始化契约、4 项公共文档检查通过；三份环境配置列入复制清单。
- 仓库 21 份标准配置均存在且未被 Git 忽略，28 个私有覆盖路径仍被忽略；源码导出选择全部标准配置，不包含私有文件。79 份 PowerShell 脚本在 5.1/7 解析通过。

## 待办与边界

- Windows PowerShell 7 重装前端依赖时出现目录非空的清理错误；改用项目现有 PowerShell 5.1 安装入口成功恢复依赖与收据，未修改全局配置或锁文件。
- 真实数据库、认证权限、外部集成、目标部署及回滚仍需验收；Windows 后端未连接真实测试数据库启动。
- 前端现有 npm 审计告警未通过升级处理。
- 本轮构建/测试分离及此前规范整理已完成；本地提交与远程同步状态以 Git 记录为准。旧公司传输包保持原样；仓库改名和交付边界见 [仓库入口](../../README.md)。
