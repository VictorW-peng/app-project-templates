Status: ready-for-agent
Blocked by: 14 Python 显式生产启动迁移

# 16: Python 离线交付与派生回归

**What to build:** 从源码、Linux cp313 wheels 离线包、index 构建和镜像验证迁移资源、授权、版本许可、体积及 DBA 材料一致。

- [ ] 派生副本保留自建修订与旧库指引，完成双端、锁及模板复制验证并同步文档。
- [ ] 按设计验证成功、拒绝与恢复路径，记录未测项。
- [ ] 完成入口验证、自审、评审复验与文档同步，区分静态和真实运行证据。

## Comments

2026-12-28 平台批准拆分。2026-12-29 Windows Python 3.13.9 verify 183 通过、18 跳过，另模板 7 和控制器 21 通过。专库管理授权、工装查询、越权拒绝、即时撤权、登录退出实测通过。index 与 cp313 wheels 构建成功，WSL 缓存 Python 3.13 镜像禁网只读挂包，从 30 份 wheel 安装导入 Alembic、驱动及版本清单，容器已清理。WSL 3.12 在打包写入前拒绝。Linux 控制和 Compose config 通过，发布夹具缺 Git 跳过 7 项。自审核对镜像白名单和恢复文档。未运行正式发布、完整应用镜像、Linux 托管、Oracle。
