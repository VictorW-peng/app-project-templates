# AI 使用后端源码模板派生项目指南

本文只服务于模板维护和新项目派生，不属于最终业务项目。派生 AI 必须先在本模板中读完本文，再复制源码、保留开发工具并生成真实项目文档。

## 1. 文件分类

| 分类 | 内容 | 目标项目处理 |
| --- | --- | --- |
| 模板专用 | `docs/docs/template-initialization.md`、`tests-template/` | 不复制 |
| 必须保留 | `startup.json`、`docs/startup.md`、 `.gitattributes`、`.gitignore`、`src/`、`scripts/`、`deploy/`、`tests/`、`docs/guide.md`、`docs/docs/development.md`、`docs/database/`、`docs/standards/`、`pyproject.toml`、`uv.lock`、`.env.example`、启停构建脚本 | 完整复制 |
| 必须改写 | `AGENTS.md`、`README.md`、`docs/README.md`、`docs/docs/README.md` 中的项目身份说明 | 以模板为基础改成真实项目事实 |
| 目标重建 | `docs/docs/STATUS.md` | 目标项目从自己的实际结果开始记录，不复制模板状态内容 |
| 外部系统 | 外部镜像、运行目录与数据库实例 | 不复制；任务明确要求时单独关联 |

`src/` 不能只复制业务代码：AI 后续开发需要其中的分层、配置、认证实现和外置 SQL；`tests/`、`docs/standards/`、`docs/database/` 与锁文件保证修改后能自检。

对支持受控 PostgreSQL 迁移的新版，完整保留版本化修订、权限清单、依赖锁与 DBA 审阅说明。派生不连接数据库，不得自动接管旧库。现有 Oracle 和手工 SQL 仍由 DBA 管理。

## 2. 推荐复制方式

直接按下列清单复制本套源码。双端入口、`startup.json` 与 `.env.example`、DBA SQL、锁文件与测试完整保留；不依赖仓库根的初始化或构建程序。

从固定提交复制时同时记录完整来源提交。单独复制 python-backend-template/ 不包含公共规范；把维护仓库 standards/ 中的 python/、database/、auth-contract.md 与 README.md 复制到目标根 standards/，生成只包含实际资料的规范索引。项目根文档的 ../standards/ 改为 standards/，docs/ 内文档的 ../../standards/ 改为 ../standards/，更深层文档相应减少一层 ../。

必须保留：

```text
.gitattributes
.gitignore
AGENTS.md                 初始化后改写
README.md                 初始化后改写
docs/guide.md、docs/delivery.md、docs/STATUS.md、docs/startup.md
docs/development.md       目标项目 AI 持续开发指南
docs/README.md            改写为目标项目文档索引，去掉模板专属入口
docs/database/            DBA 输入，保持只读边界
docs/standards/           项目数据库兼容与 SQL Mapper 约定
docs/docs/                改写索引与开发指南；STATUS 由目标重建
src/、scripts/、tests/、deploy/
pyproject.toml、uv.lock
.env.example、startup.json、compose.file.yaml、compose.prepare.yaml
service.sh、service.ps1、Dockerfile、.dockerignore、compose.yaml、template.json、startup.json
standards/                按上述范围从公共库复制并改写索引
```

不得进入目标项目：

```text
.git/
docs/docs/template-initialization.md
tests-template/           模板自身契约测试
.venv/、.venv-windows/、dist/、.runtime/
node_modules/、覆盖率、测试报告、缓存和日志
未跟踪的私有环境覆盖文件
真实密码、Token、数据库地址、钱包和证书
外部交付项目及服务器运行目录
```

配置随 `startup.json` 声明。开发可复制 `.env.example` 到 `.env.local`。命令与进程 `APP_ENV` 必须一致。显式进程值优先，其次为组件当前环境文件、声明中的安全默认。生产只读显式指定的 `APP_ENV_FILE` 或纯进程注入。UTF-8 文件使用逐行字面量赋值，保留特殊字符，重复键、未闭合引号和文件内选择器会阻断启动。私有文件不得提交或打包。

## 3. 目标项目必须保留的 AI 能力

- `docs/docs/development.md`：业务开发提示词、工具选择和交付清单。
- `AGENTS.md`：目录级强制约束，初始化后改写为真实项目契约。
- `docs/standards/`：本项目数据库兼容与 SQL Mapper 规则，随项目保留；通用 PostgreSQL 规范引用 standards/database/。
- `docs/database/`：数据库初始化结构和种子模板；只作为 DBA 变更输入，不能接入应用启动或安装流程。
- 保留 `scripts/export_openapi.py` 与应用路由、成员及角色授权、示例台账、双库 SQL 和测试。初始化不执行导出。后续联验用 `--scope application` 同步 React 的 12 条路径与 14 个操作。
- 默认保留 `AGENT_BRIDGE_ENABLED=false`。选用助手时按[使用指南](../guide.md)固定应用绑定，运行环境注入独立令牌。内部路由不进入公开文档。保留本地回归，公共 JSON 向量仅由模板测试读取。
- 默认保留 `AUTH_LOGIN_MODE=local` 和 `XJ_ENTRY_ENABLED=false`。选用[芯境首跳](../guide.md#按需接入芯境)时，固定部署模式、受众和资源，确认公钥挂载、首管通道与数据库增量。另用 `--scope xinjing` 导出选配操作，保留基座契约。切勿复制实际公钥、名单或票据。
- 维持 `APP_API_PREFIX=/api`，按站点调整 `AUTH_COOKIE_PATH` 和 `AUTH_WEB_ORIGINS`。生产来源通过运行环境提供。保留 `AUTH_EXPIRE_MINUTES` 和 `AUTH_COOKIE_PERSISTENT`，应用标识与环境用于隔离登录。
- `tests/`、验证脚本、构建脚本和锁文件：保证 AI 修改后能自检。
- 保留 `/api/auth/*` 下的 login、me、logout、password 四个操作及契约测试。登录 JSON 仅接受 `username` 和 `password`。行为变化时先写失败测试，再修改实现并核对 OpenAPI 和实际响应。

## 4. 初始化步骤

1. 派生 AI 在模板仓库中阅读根 `AGENTS.md`、本文与 `docs/docs/development.md`。
2. 使用明确路径复制清单创建目标目录；除非用户明确要求，不初始化 Git，也不创建或关联远程仓库。
3. 将目标 `AGENTS.md` 改写成真实项目最高级契约：写明项目定位，保留架构、数据库边界、脚本与验证规则，删除模板初始化章节及对本文的引用；继续链接 `docs/docs/development.md`。
4. 将目标 `README.md` 与 `docs/README.md`、`docs/docs/README.md` 的标题、定位、模块说明和运行说明改成项目事实，删除模板初始化内容及对本文的引用。
5. 根据项目标识按下方默认规则推导所有技术名称，再搜索 `python-backend-template`、`python_react_template` 和示例数据库名（`python_backend_template`）统一替换；不要要求用户重复填写可推导字段。
6. 只对 `uv.lock`、`pyproject.toml`、`.env.example`、`src/` 配置默认值和测试断言中的项目身份做定点文本替换，不刷新依赖解析，也不运行代码生成器；这是初始化阶段针对项目身份的有限例外。
7. 保留 `tests/` 作为目标项目的回归基线，替换其中的模板身份断言后即可使用；`tests-template/` 不复制。
8. 后端通过进程、IDE 或目标密钥管理注入真实连接；禁止把凭据写入已跟踪配置，也不要发明代码不会读取的配置文件。
9. 只做静态核对：目标清单完整、禁止项未复制、项目标识替换完成。不得在目标项目安装依赖、启动服务、连接数据库、运行 lint/test/`bash service.sh verify`、生成 OpenAPI、编译或构建。

项目标识不能无审查全局替换。测试断言、指标命名空间、锁文件、OpenAPI 标题需要按实际影响同步处理；数据库用户、schema 和生产地址必须来自真实环境契约。

新项目初始化不是代码验收。模板版本应在模板仓库维护阶段完成验证；初始化阶段直接复用该基线，不检查本机 Python、uv、数据库环境，也不创建 `.venv/`、`.venv-windows/`、`dist/`、测试报告。只有用户明确要求同时开发业务功能时，才进入 `docs/docs/development.md` 定义的实现与验证流程。

默认只要求用户提供项目名称和新项目的完整目标目录。项目名称可以是中文或英文；AI 自动生成稳定的 ASCII `kebab-case` 项目标识，并据此推导其他技术名称：

| 项目项 | 默认值 |
| --- | --- |
| 目标目录 | 用户提供的完整目标目录，不再自动追加项目名 |
| 模板版本 | 当前已检出且通过验证的 `HEAD` |
| 后端包名和服务名 | `<project-id>-backend` |
| 指标命名空间 | 将 `<project-id>` 中的 `-` 替换为 `_` |
| 示例数据库名称 | `<project-id>` 中的 `-` 替换为 `_`，按环境加 `_local`、`_test`、`_prod` 后缀 |

中文名称优先生成简洁、表达业务含义的英文标识；英文名称统一转换为小写 `kebab-case`。AI 在开始修改前展示一次推导结果，但不逐项询问。只有目标目录已存在且非空时才停止并请求确认，禁止覆盖现有项目。

## 5. 新项目初始化提示词

```text
请使用当前后端源码模板初始化新业务项目的 Python 后端。

项目名称：{项目名称}
创建目录：{新项目完整目标目录}

开始前完整阅读模板 AGENTS.md、docs/docs/template-initialization.md 与 docs/docs/development.md。

把创建目录直接作为最终项目根目录，不再追加项目名称。根据项目名称自动生成英文 kebab-case 项目标识，并按初始化指南的固定规则推导后端包名和服务名、指标命名空间及示例数据库名称。开始修改前一次性列出推导结果，不逐项询问。如果目标目录已存在且非空，停止并请求确认，不覆盖现有项目。

只复制 .gitattributes、.gitignore、AGENTS.md、README.md、src/、scripts/、tests/、deploy/、Dockerfile、.dockerignore、compose.yaml、template.json、docs/delivery.md、docs/STATUS.md、docs/guide.md、docs/docs/development.md、docs/README.md、docs/docs/、docs/database/、docs/standards/、pyproject.toml、uv.lock、startup.json、.env.example、compose.file.yaml、compose.prepare.yaml 和启停构建脚本，并按初始化指南复制所用公共规范到目标根 standards/，改写索引与链接。
不要复制 docs/docs/template-initialization.md、tests-template/、模板 .git、依赖、构建产物、运行目录、缓存、日志、私有环境覆盖、真实凭据或外部交付项目。

把目标 AGENTS.md、README.md 和 docs 索引改写为真实项目文档，删除模板初始化内容及对本文的引用，继续使用 docs/docs/development.md。统一更新所有项目标识以及锁文件、配置默认值、测试断言中的项目身份；仅做定点文本修改，不安装依赖，不刷新锁文件，不运行代码生成器。

初始化阶段不得安装依赖、启动服务、连接数据库、运行 lint/test/verify、生成 OpenAPI、编译或构建。只静态核对目标清单、禁止项和旧模板标识。最终简要报告目标目录、项目标识、是否完成及发现的异常，不逐项罗列复制内容、工具或未运行的验证。
```

## 本仓库目录与文档边界

本套源码位于 python-backend-template。上文复制路径以本套根目录为基准；从整合仓库的指定版本派生时，记录来源提交，按本指南的文件和公共规范清单直接复制。不要把整个 docs/ 当成目标输入，避免携带 docs/docs/template-initialization.md。

必须复制 docs/docs/development.md；docs/README.md 与 docs/docs/README.md 在目标中改写为目标文档索引，移除模板初始化、原模板状态和本仓库其他工程的链接；目标验收从新项目自己的实际结果开始记录。tests-template/、docs/docs/template-initialization.md 和本仓库历史记录仍不得复制；docs/database/、docs/standards/ 数据库 DBA 输入和开发工具保留。初始化只做静态复制核对，当前框架的维护验证与新业务初始化是两个阶段。

## 公共与项目专属资料

本文及 tests-template/ 中的模板初始化契约属于本模板，继续在本模板维护，不抽入公共规范库。派生新业务时仍按上述边界处理这些模板维护资料。

维护仓库的通用规范只维护 [根规范库](../../../standards/README.md) 一份；独立使用时按上述范围复制公共资料到目标根 standards/，改写文档链接与规范索引。项目自己的 AGENTS、FastAPI 分层、数据库兼容、SQL Mapper、业务设计及测试继续随本项目保留，不能为集中通用规范而删去。

## 构建和发布文件

复制 `service.sh`、`service.ps1`、`scripts/`、`tests/ops/`、`Dockerfile`、`.dockerignore`、`compose.yaml`、`deploy/`、`template.json` 和 [交付说明](../delivery.md)。保留 template.json 中的原始仓库、目录和模板版本。按交付说明在新项目根创建 application.json，填写应用名、业务版本、相对仓库根的程序目录和实际采用的完整模板提交。独立仓库的程序目录填 `.`。初始化只核对这些文件和标识，使用单独副本执行运行验收。
