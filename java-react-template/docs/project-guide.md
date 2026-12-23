# Java 框架使用与派生指南

本套是 Java 完整版 + React，保留若依组织、动态角色、菜单、字典、参数、权限和日志体系。能力决定见 [能力选择](feature-selection.md)，当前落实和验证见 [状态记录](STATUS.md)。

直接复制本套前后端及所需项目资料，完整保留 windows/、三份标准配置和 DBA SQL；模板身份按本指南定点改写，不依赖仓库根脚本。

## 选择和初始化业务项目

1. 记录来源仓库、完整提交、日期、产品名称和应用 ID，不将含他人未提交工作的目录当成稳定模板。
2. 确认独立管理系统或嵌入页面；嵌入时确认宿主、方式、认证/权限归属、消息协议及页面/API 路径。未明确前不自行删除认证和管理能力，已有决定直接复用。
3. 按 [能力选择](feature-selection.md) 记录新增或冲突决定，以及代码落实和实际验证；未决项保持待定。
4. 复制前后端源码、规则、规范、模板、开发工具、锁文件和测试，不复制 .git、真实凭据、node_modules、target、dist、.runtime、日志或机器缓存。README、AGENTS、docs 索引和状态按新项目事实改写，不携带模板历史验收作为新项目结论。
5. 应用身份在 frontend/project.json 维护，产品版本、框架基线和第三方版本分开管理；禁止全仓替换 platform、RuoYi 或版本号。
6. 由 DBA 审核准备独立数据库和账号；应用及工程脚本不得建库、建表、迁移或写种子。数据库、缓存、端口和认证存储按应用隔离，现有业务库不能重跑新建模板。
7. 在本项目自己的状态记录中区分决定、实现、静态检查、自动化、真实依赖联调和目标验收，没有证据的事项保持待验证。

本次整理框架不替未来业务项目决定独立或嵌入。

## 开发、环境与构建

业务遵循 Controller → Service → Mapper，统一进入 platform-business；权限码前后端一致，Springdoc 是 API 事实源。前端业务在 src/modules，通过 runtime apiClient 调用，不复制认证、权限或字典基础设施。正式业务先按 [开发指南](development.md) 完成设计和跨层契约。

环境包括 local、test、production；后端基线 JDK 17.0.20/Maven 3.9.16，前端按 package.json 和锁文件。升级需明确维护任务和对应验证，不因文档整理升级依赖。

各目录通过 install/start/restart/stop 脚本安装与人工启停。后端建议 Linux；Windows/Mac 可以共享源码，依赖、缓存和数据库不跨系统复用。支持边界以实际验证为准。

在 frontend/ 执行 `bash ./build.sh production` 生成 dist/；在 backend/ 执行 `bash ./build.sh` 打 JAR（跳过测试编译与执行），完整验证执行 `bash ./verify.sh`。不依赖 Python 或仓库根发布脚本。

## 路径与交付

PUBLIC_PATH 必须与部署端 APP_BASE_PATH 或系统 Nginx 前缀一致；公开 `<应用根>/api/*` 转发到后端 /api/*。详见 [前端部署路径](../frontend/docs/deployment.md)。

对接 app-deploy-platform 时，React dist 内容放 frontend/，后端 JAR 放 backend/app.jar；真实配置由 config/backend.env 或目标运行环境注入。保留已有配置、data、logs、runtime，不以示例覆盖。源码维护不构成修改外部部署目录的授权。

## 验收与升级

自动化按本套规则执行。目标验收另查真实数据库和缓存、管理员/普通用户权限、页面深链接、根/子路径 API、文件和外部集成、安装升级及回滚。模拟 API、包检查和旧机器通过记录不能代替当前目标证据。

升级先比较来源基线，逐项合并框架修复、业务和 DBA 输入，保留未提交工作与凭据；隔离验证后再按已授权流程操作目标。没有实际验收前，不宣称新的稳定发布基线。

项目自己的若依、接口、错误码、业务模块、设计模板和初始化约定随项目资料保留。仅通用 Java/Spring Boot、前端/UI 通则和通用设计简报引用 [公共规范库](../../standards/README.md)，维护仓库只保留一份公共正文。独立使用时，将 java/、database/、frontend/、ui/ 与 templates/frontend/ 复制到目标根 standards/，为实际采用的资料生成 standards/README.md 索引，并按文件位置改写链接。例如前后端根文档中的 ../../standards/ 改为 ../standards/，更深层文档相应减少一层 ../。生成器和规范检查已兼容目标根的 standards/；SQL 原样保留，不由应用自动执行。
