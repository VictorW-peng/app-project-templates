# Python 后端模板初始化

本文仅用于维护模板和派生项目，不属于最终业务项目。先读工程 `AGENTS.md` 和 [开发指南](development.md)。确定项目名称、完整目标目录和已验证的来源提交。目标目录非空时先确认处理方式，不覆盖已有项目。

## 复制清单

以下路径相对于 `python-backend-template/`。保留目录中全部受控文件，包括测试、版本化修订、对象与权限清单、业务计划、DBA 审阅材料和交付脚本。

| 处理 | 文件与目录 |
| --- | --- |
| 复制源码、工具与依赖 | `.gitattributes`、`.gitignore`、`src/`、`scripts/`、`tests/`、`pyproject.toml`、`uv.lock` |
| 保留配置与交付入口 | `startup.json`、`.env.example`、`build.env`、`service.sh`、`service.ps1`、`Dockerfile`、`.dockerignore`、`compose.yaml`、`compose.file.yaml`、`compose.prepare.yaml`、`deploy/`、`template.json` |
| 保留项目文档 | `docs/startup.md`、`docs/development.md`、`docs/guide.md`、`docs/delivery.md`、`docs/database/`、`docs/standards/` |
| 按业务事实改写 | `AGENTS.md`、`README.md`、`docs/README.md`。去掉模板初始化链接和模板专用测试说明，保留开发、数据库与验证约束 |
| 在目标中创建 | 按[交付说明](delivery.md)创建 `application.json`，重建 `docs/STATUS.md`，只记录目标项目的待办与实测结果 |
| 排除 | `docs/initialization.md`、`tests-template/`、`.git/`、虚拟环境、构建产物、缓存、日志、运行目录、私有配置、核准文件、凭据与证书 |

从[公共规范库](../../standards/README.md)另复制 `standards/python/`、`standards/database/` 和完整的 `standards/auth-contract.md` → `standards/agent-access-v1.md` → `standards/agent-access-v1.json` 依赖链。在目标仓库根重建 `standards/README.md`，只列实际采用的资料。按组件所在层级重算相对链接，独立仓库根文档用 `standards/`，`docs/` 中的文档用 `../standards/` 指向公共库。

## 项目身份与默认值

1. 根据项目名推导稳定的小写 ASCII `kebab-case` 标识。`PROJECT_ID=<project-id>` 在同一项目各环境保持一致。后端 `APP_NAME=<project-id>-backend`，包名和服务名与之对应。将标识中的连字符改成下划线作为指标命名空间，示例库名和账号加环境后缀 `_local`、`_test` 或 `_prod`。实际库名、账号、schema 和地址由环境提供方确认。
2. 按 `startup.json` 中的派生字段更新三套环境的默认值，同步 `.env.example`、`pyproject.toml`、`uv.lock`、源码默认值、OpenAPI 标题与测试中的身份断言。只改相关字段，保留依赖解析与版本。按实际装配核对端口、网页来源和数据库示例名。
3. 保留 `template.json` 的原仓库、目录和版本。`application.json` 记录应用名、业务版本、相对仓库根的程序目录（独立仓为 `.`）与实际采用的完整模板提交。只在明确要求时初始化 Git 或关联远程仓库。

## 运行与接口边界

- 保留 `src/app/bootstrap/` 装配和四项认证操作。`APP_API_PREFIX=/api`，按浏览器可见路径调整 `AUTH_COOKIE_PATH`，按环境核对 `AUTH_WEB_ORIGINS`，生产使用 HTTPS。真实连接和凭据由运行环境注入。
- [受控 PostgreSQL](startup.md) 通过 Alembic 执行审核后的版本化修订，不得自动接管旧库。Oracle 或外管库走 [DBA 流程](database/README.md)，手工 SQL 不接入启动或安装。
- 保留 `scripts/export_openapi.py`。联验时用 `--scope application` 导出 12 条路径、14 项操作。助手桥接默认关闭，按[接入说明](guide.md#按需接入助手)配置应用绑定和专用令牌，内部接口不进入公开契约。
- 默认 `AUTH_LOGIN_MODE=local`、`XJ_ENTRY_ENABLED=false`。选用[芯境](guide.md#按需接入芯境)时核对公钥挂载、受众、资源、结构版本和首管通道，以 `--scope xinjing` 单独导出选配操作。

## 初始化核对

仅静态检查复制清单、排除项、身份字段、引用与路径。不要安装依赖、刷新锁、启动服务、连接数据库、运行测试、导出 OpenAPI 或构建。模板维护在模板仓库执行契约测试，目标项目的开发和运行验收按 [开发指南](development.md) 分开进行。

```text
请按 docs/initialization.md 的清单初始化 Python 后端。
项目名称为 {名称}，目标目录为 {完整路径}。
先展示推导的项目身份，完成后报告目标路径、静态核对结果和异常。
```
