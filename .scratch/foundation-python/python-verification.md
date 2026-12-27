# PY1 · Windows 离线验收

2026-12-27，在内嵌模板仓 `main` 工作树验证[工单](issues/01-python.md)。范围为 Python 独立应用。未改前端、共享标准或初始化器，未安装新依赖，未连接实际服务或数据库。

## 复现与结果

在 `python-backend-template/` 复用锁定环境。下列导出命令为每次复验生成独立路径。

```powershell
.\.venv-windows\Scripts\python.exe -m pytest tests/integration/test_auth_api.py tests/unit/test_openapi_export.py -q
.\service.ps1 verify
$output = Join-Path $PWD ".codex-temp/py1-$([guid]::NewGuid())/application.json"
.\.venv-windows\Scripts\python.exe scripts/export_openapi.py --scope application --output $output
```

- 先扩展认证、导出、配置和安全测试，初跑 9 失败、28 通过。网页正文泄露 Bearer 字段，管理和台账未注册，导出缺 scope，配置未校验来源与有效期。
- 实现后，以上四组加配置校验与双库测试阶段性通过 72 项。补并发改密、换人和退出等边界后，单独执行上方认证与导出测试，31 项通过。最后在原用例中补跨页选项、100 项角色清空与重复清空。
- Windows 完整验证通过。控制器生命周期与清理契约 21 项、依赖锁检查、Ruff、pytest 119 项及模板契约 6 项通过。另跳过 Linux 发布 7 项、Linux shell 脚本 11 项。控制器仅运行其临时测试夹具，未启动实际应用。
- 真实路由导出两次内容稳定，server 为 `/api`。只读对照 [React 快照](../../react-frontend-template/openapi/openapi.json)，12 条路径、14 个操作的方法与 ID、参数名及位置、认证方式、状态码、请求和响应引用、登录 oneOf 与 26 个模型的字段、类型、数组项和必填项一致。未要求描述或整个 JSON 逐字节相同。未运行前端同步。

## 评审项与证据

- [x] [TestClient](../../python-backend-template/tests/integration/test_auth_api.py) 遍历全部 14 个操作的拒绝路径，响应与独立拒绝审计的请求 ID 一致。覆盖登录恢复、改密和退出 204、成员与角色操作、台账、来源拒绝、重复或混合凭据及脱敏 500。认证和业务保留各自错误体，参数错误 400，不改变其他接口的 422。
- [x] 同一请求换人先提交原次实际撤销，签发失败不复活旧次。目标锁、替换和成功审计共用事务。替身模拟第二条审计失败，验证 100 项授权和首条审计同时回滚。验证两类管理人权限差异、即时撤权及恢复。并发改密用双线程和条件更新替身验证只允许一个成功。
- [x] [可控 UTC 时钟](../../python-backend-template/tests/unit/test_system_security.py) 验第 71 小时、最后 20 分钟、最后 1 秒、不足 1 秒、满 72 小时和慢审计。验证应用、环境、渠道、版本、单次退出、重复停用及再启用不恢复旧登录。
- [x] [双库检查](../../python-backend-template/tests/unit/test_system_database.py) 离线编译 SQLAlchemy 语句、检查方言映射和 DBA 输入文本。核对版本、改密旧散列、目标锁、种子拒绝占位、首管 ID 1 和自增起点 100。未执行 SQL，语法、驱动、约束及隔离行为仍需实库确认。

## 首轮修正

2026-12-27。先运行 `.\.venv-windows\Scripts\python.exe -m pytest tests/integration/test_auth_api.py tests/unit/test_system_database.py -k "path_id or nonempty_body or dba_inputs" -q`，8 项失败、1 项通过。TestClient 复现三类 PUT 用 `100.0` 改动目标 100，以及两渠道带文本或空 JSON 对象退出仍成功。Oracle 审计列显式为 BYTE，PostgreSQL 按字符计。修正后同命令 9 项通过。

- R01 传入小数、零、负数或越界值时 400 且目标数据不变。合法路径和审计使用同一个整数。
- R02 非空正文 400，不清 Cookie，原登录仍能访问 me。空正文退出 204。
- R04 Oracle 首建改为 `VARCHAR2(2000 CHAR)`，仍受数据库字节上限约束。未匹配的 404、405 继续走原处理。未接实库，R03 由平台在派生副本验证。

## R08 派生规范定位

2026-12-27。平台在 `/tools/` 派生副本报告后端 134 项通过、18 项 Linux 跳过，唯一失败为[数据库规范测试](../../python-backend-template/tests/unit/test_database_standard.py)。原定位只看后端和父目录，漏掉 `services/backend` 对应的项目根。

- [x] 参照 Java J04 和[交付清单](../../python-backend-template/docs/delivery.md)，按后端 `application.json` 的 `project_dir` 精确核对实际 POSIX 路径分段。`.` 指独立工程根。无清单保留本地与父目录两种模板布局。有清单时只读取项目根规范并核对两个文档的完整链接，缺失时不借用其他目录的副本。
- [x] 旧逻辑跑新增场景，10 项失败、6 项通过。修正后补目录大小写错配，从 Python 工程运行 `.\.venv-windows\Scripts\python.exe -m pytest tests/unit/test_database_standard.py tests-template -q`，17 项单测和 7 项模板测试全部通过。覆盖 `.`、`backend`、`services/backend`、`custom/servers/api`、非法声明、缺失规范和无清单布局。定向 Ruff 与 `git diff --check` 通过。
- [ ] 平台重新生成实际派生副本，独立运行后端 `.\service.ps1 verify`。本轮仅改测试和记录，未运行真实服务、数据库或模型。

### R06 与 R07 的核对边界

- R06。三环境静态比对 Python 服务名与 Agent Cookie 校验表达式。模板名和派生示例 `tools-backend` 均匹配，手工配置 `tools.backend` 时 Python 接受、Agent 拒绝。初始化器采用 ASCII kebab-case 标识加 `-backend`，默认路径不受影响。若要收紧自定义服务名，需另行协调配置契约。
- R07。三份环境文件的示例库名为 `app_service_platform_local`、`app_service_platform_test`、`app_service_platform_prod`，与[派生指南](../../python-backend-template/docs/docs/template-initialization.md)中的 `python_backend_template` 替换提示不一致。初始化器未按该提示重写库名，运行时仍需显式注入实际 `DATABASE__URL`。本单未改环境文件、初始化器或命名规则。

## 平台交接

沿用[使用指南](../../python-backend-template/docs/guide.md)的 `AUTH__EXPIRE_MINUTES=4320`、`AUTH__COOKIE_PERSISTENT=true`、`AUTH__COOKIE_PATH=/api`。本机 `AUTH__WEB_ORIGINS=http://127.0.0.1:15010,http://localhost:15010`，生产注入准确 HTTPS 来源。Cookie 名为 `app_session_<APP__SERVICE_NAME>_<APP__ENV>`。子路径设 `AUTH__COOKIE_PATH=/tools/api`，外部代理到 15012 的 `/api`。

- [ ] 按[DBA 指南](../../python-backend-template/docs/database/README.md)在独立新 PostgreSQL 的固定 `app` schema 准备首管，受控替换账号与 scrypt 散列。验证真实并发、回滚、权限和审计。Oracle 独立验证。
- [ ] P5 在改名后的派生后端重新导出，将前端 `OPENAPI_SOURCE` 显式设为上述文件的绝对路径，执行 `npm run api:sync`、`npm run api:check`、两端 verify 和生产构建。根路径及 `/tools/` 由平台在浏览器跑 P1–P4。Linux、生产代理及发布链路本轮未验。
