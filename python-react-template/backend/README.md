# Python 后端

FastAPI + SQLAlchemy，保留原认证、RBAC、系统管理、PostgreSQL/Oracle、调度、日志与 Prometheus。bootstrap 是唯一装配入口；数据库连接使用 DATABASE__URL，真实凭据由运行环境注入。

```bash
bash ./install.sh
bash ./verify.sh
bash ./build.sh production
bash ./start.sh local
bash ./restart.sh local
bash ./stop.sh
```

在本目录执行，使用本机 Linux Python 3.13/uv。构建产物在 dist/，保留源码、锁定依赖、启动脚本和所选 wheels/index 模式；不复制其他系统的 .venv。前端单独构建，外部发布需显式目标与授权。

- [文档索引](docs/README.md)、[使用与配置](docs/guide.md)。
- [PostgreSQL 数据库规范](../../standards/database/postgresql-database-standard-v1.1.md)。
- [双数据库兼容标准](docs/standards/database-compatibility-standard.md)。
- [SQL Mapper 标准](docs/standards/sql-mapper.md)。
- [数据库初始化与契约](docs/database/README.md)：仅供 DBA，不自动建表、迁移或灌种子。
- [协作规则](AGENTS.md)。
