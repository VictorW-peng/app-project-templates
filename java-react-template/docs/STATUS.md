# java-react-template 当前状态

更新日期：2026-11-10。

## 当前实现

- build.sh / windows/build.ps1 只构建应用产物，测试与 lint 通过 verify 或独立测试命令执行；测试源码保留在项目内，构建产物排除测试目录。local/test/production 仍按原环境语义构建。
- 本套直接复制、独立使用；完整保留本套脚本、配置、测试与 DBA 输入，公共规范按初始化指南复制并调整引用。Java + React 的若依分层、DTO/VO、权限与错误码仍由本套开发文档确定。
- React + RuoYi 管理后台，保留 PostgreSQL、可选 Oracle 及 Redis/database 缓存；业务进入 platform-business。
- 直接维护可提交的 .env.local、.env.test、.env.production；标准配置只含默认值和占位值，不保留 example 副本。本机私有覆盖被 Git 忽略且不入包。
- Linux 与 Windows 脚本各自维护依赖和进程，test 可构建与启停，production 由外部交付流程管理。
- 后端 docs 精简为 8 份说明与 2 份 SQL：运行入口、开发约定、接口/错误码、设计空白模板、三个运维专题与 DBA 输入。重复规范及已实现功能的设计记录并入对应专题，通用规范继续引用根 standards。

## 最近验证

- 本轮构建/测试分离：Linux/Windows 前端完整类型、lint、样式、47 项 Node 与 117 项 Vitest 检查通过，test 构建通过；Linux 后端 verify 与 build 通过，日志确认不复制测试资源、不编译或执行测试，JAR 检查无测试类。Windows Java 缺基线工具链，未实际构建。
- 以下为此前工程验证记录；当前目标环境、外部依赖及部署验收仍按实际证据另行记录。
- 本轮文档整理：330 处本地 Markdown 链接及旧路径引用检查、45 项前端工程/文档守卫、4 项公共文档检查通过。两份 DBA SQL 和项目 Maven 设置的 SHA-256 与整理前一致；业务源码、脚本及依赖未变，未重复业务构建或执行数据库初始化。
- 最近完整工程验证记录：Windows 前端 lint、样式、117 项 Vitest、test 构建与启停通过；Linux 后端 verify 通过。三环境配置、私有覆盖优先级和 PowerShell 5.1/7 解析已有验证，详情通过 Git 追溯。

## 待办与边界

- Windows PowerShell 7 重装前端依赖时出现目录非空的清理错误；改用项目现有 PowerShell 5.1 安装入口成功恢复依赖与收据，未修改全局配置或锁文件。
- 根 tools/ 的工具源码已删除；两份被 Git 忽略的 Python 编译缓存及空目录清理被自动审批策略拦截，不参与源码提交。
- 真实 PostgreSQL/Redis/Oracle、权限、目标部署和回滚仍需验收。
- Windows Java 构建/运行仍缺 JDK 17.0.20、Maven 3.9.16；前端现有 npm 审计告警未通过升级处理。
- 本轮构建/测试分离及此前规范整理已完成；本地提交与远程同步状态以 Git 记录为准。旧公司传输包保持原样；仓库改名和交付边界见 [仓库入口](../../README.md)。
