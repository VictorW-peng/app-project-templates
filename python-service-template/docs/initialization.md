# 从 Python 服务模板建立新项目

## 输入与边界

先读取 [AGENTS](../AGENTS.md) 和 [能力选择](feature-selection.md)。提供项目名称、完整目标目录，并集中确认未决的运行方式、认证归属、路径及外部依赖；已有答案直接复用。目标目录就是最终项目根目录，不自动追加项目名；已存在且非空时先确认，不覆盖。

只初始化文件，不安装依赖、启动服务、连接数据库、生成契约或构建。模板维护的实际检查记录不能当成新业务项目验收。

直接复制本套源码及所需资料，按下列清单初始化业务；安装、验证、构建和启停继续使用本项目自己的脚本。

## 复制与身份改写

1. 选定已验证来源提交，记录仓库、完整提交、日期与选择。复制路径以本模板根目录为基准，不复制其他同仓库工程。未提交模板须先说明来源和检查状态，不虚构已发布版本。
2. 复制 `.gitattributes`、`.gitignore`、AGENTS.md、README.md、`.env.local`、`.env.test`、`.env.production`、service.sh、service.ps1、src/、scripts/、tests/、deploy/ 及运行所需配置。同时复制 pyproject.toml、uv.lock、uv.toml。
3. docs/ 只复制 development.md、operations.md、feature-selection.md、delivery.md；生成目标 docs/README.md 与新的 STATUS.md。不要复制本文、模板 STATUS 或历史验收。本项目源码、测试及专项资料保留；公共规范采用 python/ 与 templates/service-feature-design.md，从维护仓库的 standards/ 复制到目标根 standards/，生成只列实际资料的规范索引，并改写链接。项目根文档的 ../standards/ 改为 standards/，docs 文档的 ../../standards/ 改为 ../standards/。
4. 不复制 .git/、.venv/、.venv-windows/、node_modules/、target/、dist/、.runtime/、缓存、日志、真实 .env、凭据、私有环境覆盖和其他工程。检查复制树中没有符号链接指向外部内容。
5. 根据项目名称推导 ASCII kebab-case 标识，开始改写前展示一次；中文名称可用简洁英文业务名。改写根 README、AGENTS 和 docs 索引为实际业务说明，保留适用工程规则，移除模板初始化入口和其他工程链接。
6. 定点更新 pyproject 项目名、uv.lock 中根项目名、API 标题、包产物名以及 scripts/package.py 和相关脚本中的身份。默认 Python 包名 service_app 可保留；改包名时同步导入、脚本与测试。只修改锁中的根项目身份，不重新解析依赖。
7. 新 STATUS 记录来源、已确认与待定选择、复制检查结果及下一步。静态检查旧身份、文档链接、禁止项和相对路径，确保运行代码不依赖仓库父目录；公共规范的文档引用按可访问位置改写。

## 可复用请求

“请使用 python-service-template 初始化项目。项目名称：……；完整目标目录：……。先阅读初始化指南和规则，集中确认未决能力，再按白名单复制、改写身份与目标文档。只做静态检查，保留锁文件与开发工具，不安装、不启动、不连接数据库、不构建，不创建外部部署项目。”

当任务明确包含正式业务开发时，初始化后进入 [开发指南](development.md)，按业务变更范围完成验证。

本初始化指南、能力选择与相关项目契约属于本项目，不移入公共规范库。派生时复制本项目专项资料，维护仓库引用根公共库一份；独立使用时按上述范围复制所用公共规范，项目资料仍留在项目内。

## 构建和发布文件

复制 `service.sh`、`service.ps1`、`scripts/`、`tests/ops/`、`Dockerfile`、`.dockerignore`、`compose.yaml`、`deploy/`、`template.json` 和 [交付说明](delivery.md)。保留 template.json 中的原始仓库、目录和模板版本。按交付说明在新项目根创建 application.json，填写应用名、业务版本、相对仓库根的程序目录和实际采用的完整模板提交。独立仓库的程序目录填 `.`。初始化只核对这些文件和标识，使用单独副本执行运行验收。
