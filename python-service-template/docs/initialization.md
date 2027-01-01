# 从 Python 服务模板建立新项目

## 输入与边界

先读取 [AGENTS](../AGENTS.md) 和 [能力选择](feature-selection.md)。提供项目名称、完整目标目录，并集中确认未决的运行方式、认证归属、路径及外部依赖；已有答案直接复用。目标目录就是最终项目根目录，不自动追加项目名；已存在且非空时先确认，不覆盖。

只初始化文件，不安装依赖、启动服务、连接数据库、生成契约或构建。模板维护的实际检查记录不能当成新业务项目验收。

## 复制与身份改写

1. 选定已验证来源提交，记录仓库、完整提交、日期与选择。复制路径以本模板根目录为基准，不复制其他同仓库工程。未提交模板须先说明来源和检查状态，不虚构已发布版本。
2. 复制 `.gitattributes`、`.gitignore`、`AGENTS.md`、`README.md`、`startup.json`、`.env.example`、`service.sh`、`service.ps1`、`template.json`、`Dockerfile`、`.dockerignore`、`compose.yaml`、`deploy/`、`src/`、`scripts/`、`tests/`（含 `tests/ops/`）以及 `pyproject.toml`、`uv.lock` 和 `uv.toml`。
3. 保留 `docs/development.md`、`docs/operations.md`、`docs/delivery.md` 和 `docs/feature-selection.md`。重建 `docs/README.md` 和 `docs/STATUS.md`，排除本指南和模板验收记录。从公共库复制 `standards/python/` 与 `standards/templates/service-feature-design.md`，重建目标根 `standards/README.md`。按实际目录改写链接，独立仓库根文档用 `standards/`，`docs/` 内用 `../standards/`。
4. 不复制 .git/、.venv/、.venv-windows/、node_modules/、target/、dist/、.runtime/、缓存、日志、真实 .env、凭据、私有环境覆盖和其他工程。检查复制树中没有符号链接指向外部内容。
5. 按名称推导小写 ASCII `kebab-case` 标识并展示。按项目事实改写 README、AGENTS、文档索引、`startup.json` 中的身份默认值和 `.env.example`，移除模板初始化入口。保留 `template.json` 原仓库、目录与版本，按[交付流程](delivery.md)新建 `application.json`，记录应用名、业务版本、相对业务仓库根的程序目录（独立仓为 `.`）和实际采用的完整模板提交。
6. 定点更新 pyproject 项目名、uv.lock 中根项目名、API 标题、包产物名以及 scripts/package.py 和相关脚本中的身份。默认 Python 包名 service_app 可保留；改包名时同步导入、脚本与测试。只修改锁中的根项目身份，不重新解析依赖。
7. 新 STATUS 记录来源、已确认与待定选择、复制检查结果及下一步。静态检查旧身份、文档链接、禁止项和相对路径，确保运行代码不依赖仓库父目录；公共规范的文档引用按可访问位置改写。

## 可复用请求

“请按 python-service-template 的初始化指南和复制清单，在 {完整路径} 创建 {项目名称}。先确认未决能力，完成身份改写和静态核对后报告结果。”

当任务明确包含正式业务开发时，初始化后进入 [开发指南](development.md)，按业务变更范围完成验证。
