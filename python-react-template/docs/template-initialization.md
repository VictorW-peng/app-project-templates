# AI 使用源码模板初始化项目指南

本文只服务于模板维护和新项目初始化，不属于最终业务项目。初始化 AI 必须先在模板仓库中读完本文，再复制源码、保留项目开发工具并生成真实项目文档。

## 1. 文件分类

| 分类 | 内容 | 目标项目处理 |
| --- | --- | --- |
| 模板专用 | `docs/template-initialization.md`、根 `tests/` | 不复制 |
| 必须保留 | `.gitattributes`、`.gitignore`、`docs/development.md`、`docs/README.md`、`frontend/`、`backend/` | 完整复制 |
| 必须改写 | 根 `AGENTS.md`、根 `README.md`、`docs/README.md`、前后端 README 中的项目身份说明 | 以模板为基础改成真实项目事实 |
| 外部系统 | Docker、离线安装、服务器运行目录、数据库结构交付 | 不复制；任务明确要求时单独关联 |

`frontend/` 和 `backend/` 不能只复制 `src/`。AI 后续开发需要其中的 AGENTS、标准、设计模板、参考模块、CLI、生成器、OpenAPI 工具、配置模板、锁文件和测试。

## 2. 推荐复制方式

直接按下列清单复制本套源码。前后端 windows/、三份标准配置、DBA SQL、锁文件与开发工具完整保留；不依赖仓库根的初始化或构建程序。

从固定提交复制时同时记录完整来源提交。单独复制 python-react-template/ 不包含公共规范；把维护仓库 standards/ 中的 python/、database/、frontend/、ui/ 和 templates/frontend/ 复制到目标根 standards/，生成只包含实际资料的规范索引。项目根文档的 ../standards/ 改为 standards/，前后端文档的 ../../standards/ 改为 ../standards/，更深层文档相应减少一层 ../；生成器和规范检查兼容这两种布局。

必须保留：

```text
.gitattributes
.gitignore
AGENTS.md                 初始化后改写
docs/development.md   目标项目 AI 持续开发指南
README.md                 初始化后改写
docs/README.md            改写为目标项目文档索引，去掉模板专属入口
frontend/                 完整目录
backend/                  完整目录
standards/                按上述范围从公共库复制并改写索引
```

不得进入目标项目：

```text
.git/
docs/template-initialization.md
根 tests/                 模板自身契约测试
node_modules/、.venv/、dist/、.runtime/
覆盖率、测试报告、缓存和日志
未跟踪的私有环境覆盖文件
真实密码、Token、数据库地址、钱包和证书
外部交付项目及服务器运行目录
```

前后端已跟踪的 `.env.local`、`.env.test`、`.env.production` 和 runtime JSON 是非敏感环境模板，需要复制。它们只能保存占位值和可提交默认值；真实凭据通过进程环境或目标运行环境注入。

## 3. 目标项目必须保留的 AI 能力

- `docs/development.md`：业务开发提示词、工具选择和交付清单。
- `frontend/AGENTS.md`、`backend/AGENTS.md`：目录级强制约束。
- 根 `standards/frontend/` 与 `standards/templates/frontend/`：通用前端规范和设计简报；母仓库维护一份，独立项目按采用范围复制；本项目自行增加的专项前端资料仍保留在本项目。
- `frontend/src/modules/reference-examples/`：local 环境的完整交互参考。
- `frontend/scripts/generate-module.mjs`：业务模块生成器。
- `frontend/scripts/sync-openapi.mjs`、`frontend/openapi/`、`frontend/src/generated/api/`：API 契约同步基线。
- Ant Design CLI 相关依赖和 npm scripts：组件文档、示例、Token、语义结构和用法检查。
- `backend/docs/standards/`：本项目双数据库兼容与 SQL Mapper 规则，随项目保留；通用 PostgreSQL 规范引用根 `standards/database/`。
- `backend/docs/database/`：数据库初始化结构和种子模板；只作为 DBA 变更输入，不能接入应用启动或安装流程。
- `backend/scripts/export_openapi.py`：真实后端 OpenAPI 导出。
- 前后端测试、验证脚本、构建脚本和锁文件：保证 AI 修改后能自检。

生成的 OpenAPI 类型和视觉截图属于已验证基线，应随模板复制；真实契约、品牌或页面发生变化后，必须通过对应工具重新生成或经评审更新。

## 4. 初始化步骤

1. 初始化 AI 在模板仓库中阅读根 `AGENTS.md`、本文、`docs/development.md` 以及前后端 AGENTS。
2. 使用明确路径复制清单创建目标目录；除非用户明确要求，不初始化 Git，也不创建或关联远程仓库。
3. 将目标根 `AGENTS.md` 改写成真实项目最高级契约：写明项目定位，保留架构、安全、AI 工具和验证规则，删除模板初始化章节及对本文的引用；继续链接 `docs/development.md`。
4. 将目标根 README 和前后端 README 的标题、定位、真实模块与运行说明改成项目事实，删除模板初始化内容及对本文的引用。
5. 根据项目标识按下方默认规则推导所有技术名称，再搜索 `python-react-template`、`python_react_template` 和 `Python React Template` 统一替换；不要要求用户重复填写可推导字段。
6. 只对 `package-lock.json`、`uv.lock`、OpenAPI 基线和生成类型中的项目身份做定点文本替换，不刷新依赖解析，也不运行代码生成器；这是初始化阶段针对项目身份的有限例外。
7. 同步测试和非敏感环境模板中的项目身份，但不执行测试，也不从后端重新生成 OpenAPI 或前端类型。首次真实契约变化时再按业务开发指南同步生成。
8. 保留 `reference-examples` 作为 local 工程参考，production 不注册参考路由；开发真实业务时替换 Demo 契约而不是复制示例字段。
9. 前端可使用被忽略的 `.env.<mode>.local` 覆盖；后端通过进程、IDE 或目标密钥管理环境注入真实连接。禁止把凭据写入已跟踪模板，也不要发明代码不会读取的配置文件。
10. 只做静态核对：目标清单完整、禁止项未复制、项目标识替换完成。不得在目标项目安装依赖、启动服务、连接数据库、运行 lint/test/E2E/`verify.sh`、生成 OpenAPI、编译或构建。

项目标识不能无审查全局替换。测试数据、指标断言、锁文件、OpenAPI 标题、运行时消息前缀和视觉基线需要按实际影响同步处理；数据库用户、schema 和生产地址必须来自真实环境契约。

新项目初始化不是代码验收。模板版本应在模板仓库维护阶段完成验证；初始化阶段直接复用该基线，不检查本机 Node.js、npm、Python、uv、数据库或浏览器环境，也不创建 `node_modules/`、`.venv/`、`dist/`、测试报告或截图。只有用户明确要求同时开发业务功能时，才进入 `docs/development.md` 定义的实现与验证流程。

默认只要求用户提供项目名称和新项目的完整目标目录。项目名称可以是中文或英文；AI 自动生成稳定的 ASCII `kebab-case` 项目标识，并据此推导其他技术名称：

| 项目项 | 默认值 |
| --- | --- |
| 目标目录 | 用户提供的完整目标目录，不再自动追加项目名 |
| 模板版本 | 当前已检出且通过验证的 `HEAD` |
| 前端包名 | `<project-id>-frontend` |
| 应用 ID | `<project-id>` |
| 后端包名和服务名 | `<project-id>-backend` |
| 指标命名空间 | 将 `<project-id>` 中的 `-` 替换为 `_` |
| 示例数据库名称 | 将 `<project-id>` 中的 `-` 替换为 `_` |

中文名称优先生成简洁、表达业务含义的英文标识；英文名称统一转换为小写 `kebab-case`。AI 在开始修改前展示一次推导结果，但不逐项询问。只有目标目录已存在且非空时才停止并请求确认，禁止覆盖现有项目。

## 5. 新项目初始化提示词

```text
请使用当前仓库作为源码模板初始化新业务项目。

项目名称：{项目名称}
创建目录：{新项目完整目标目录}

开始前完整阅读模板根 AGENTS.md、docs/template-initialization.md、
docs/development.md 及前后端 AGENTS.md。

把创建目录直接作为最终项目根目录，不再追加项目名称。根据项目名称自动生成英文
`kebab-case` 项目标识，并按初始化指南的固定规则推导前端包名、应用 ID、后端包名和服务名、
指标命名空间及示例数据库名称。开始修改前一次性列出推导结果，不逐项询问。如果目标目录
已存在且非空，停止并请求确认，不覆盖现有项目。

只复制 .gitattributes、.gitignore、AGENTS.md、docs/development.md、docs/README.md、README.md、
frontend/ 和 backend/，并按初始化指南复制所用公共规范到目标根 standards/，改写索引与链接。
不要复制 docs/template-initialization.md、模板根 tests、模板 .git、
依赖、构建产物、运行目录、缓存、日志、私有环境覆盖、真实凭据或外部交付项目。

保留前后端全部 AI 开发规范、设计模板、参考模块、Ant Design CLI、模块生成器、
OpenAPI 工具、配置模板、测试、构建脚本和锁文件。

把目标根 AGENTS.md、根 README 和前后端 README 改写为真实项目文档，删除模板初始化
内容及对 docs/template-initialization.md 的引用，继续使用 docs/development.md。
统一更新所有项目标识以及锁文件、测试、环境模板、OpenAPI 基线和生成类型中的项目身份；
仅做定点文本修改，不安装依赖，不刷新锁文件，不运行代码生成器。

初始化阶段不得安装依赖、启动服务、连接数据库、运行 lint/test/E2E/verify、生成 OpenAPI、
编译或构建。只静态核对目标清单、禁止项和旧项目标识。最终简要报告目标目录、项目标识、
是否完成及发现的异常，不逐项罗列复制内容、工具或未运行的验证。除非任务另外明确要求，
不创建外部部署项目。
```

## 本仓库目录与文档边界

本套源码位于 python-react-template。上文复制路径以本套根目录为基准；从整合仓库的指定版本派生时，记录来源提交，按本指南的文件和公共规范清单直接复制。不要把整个 docs/ 当成目标输入，避免携带 docs/template-initialization.md。

必须复制 docs/development.md；docs/README.md 在目标中改写为目标文档索引，移除模板初始化、原模板来源、原模板状态和本仓库其他工程的链接；目标验收从新项目自己的实际结果开始记录。根模板 tests/、docs/template-initialization.md 和本仓库历史记录仍不得复制；frontend/docs、backend/docs、数据库 DBA 输入和开发工具保留。初始化只做静态复制核对，当前框架的维护验证与新业务初始化是两个阶段。

## 公共与项目专属资料

本文及根 tests/ 中的 Python 模板初始化契约属于本模板，继续在本模板维护，不抽入公共规范库。派生新业务时仍按上述边界处理这些模板维护资料。

维护仓库的通用规范与设计简报只维护 [根规范库](../../standards/README.md) 一份；独立使用时按上述范围复制公共资料到目标根 standards/，改写文档链接与规范索引；生成器和规范检查同时兼容独立目录。项目自己的 AGENTS、FastAPI 分层、数据库兼容、SQL Mapper、业务设计及测试继续随本项目保留，不能为集中通用规范而删去。
