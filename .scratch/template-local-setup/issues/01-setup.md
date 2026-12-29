Status: ready-for-agent
Blocked by: None

# 独立模板首次启动

按[设计](../design.md)实现双端入口、配置写入与安装衔接，更新开发文档。用户已授权补齐此项。平台对照六模板的共同实现与实际启动结果。

- [x] A1 至 A2　隔离 Git 下使用真实声明验证生成、保护、重入、取消和缺项。
- [x] A3 至 A4　独立运行两个系统入口，核对安装与数据库职责，并验证派生流程不重复执行。

## Comments

2026-12-29，按用户确认的开发就绪范围验收。39fcdc9 的五个原始模板在 Windows 使用本机工具链与依赖缓存完成安装，Java 与 Python 后端分别使用回环 PostgreSQL 17.7 专库，按 setup、prepare、start 执行。React 与独立 Java、Python 服务直接从 start 进入引导。四个服务的健康或就绪接口、两个独立服务的示例接口和 React 首页均返回 HTTP 200。status 正常，均已停止。此记录补齐 R01 所需的 Windows 实机开发就绪证据，原始评审结论保留。

Windows 和 WSL 均运行独立配置回归，三套文件被 Git 忽略。交互中断的替身测试在保存之前返回。WSL 另验真实 Bash 向导的缺凭据提示，完整服务启停在 Windows 验证。平台用仓内初始化器生成 Python + React + Agent，根命令启动后三端 healthy，再次启动复用进程，未触发独立向导。实际数据库采用预先批准的测试目标，首次管理员通过受控文件开通。本轮不含完整登录与权限验收。
