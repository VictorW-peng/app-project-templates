# 源码构建与正式交付

以下命令在本程序目录执行。Windows 原生入口见 [Windows 运维](../scripts/windows/README.md)。源码可独立复制。构建主机需要能取得基础镜像和项目配置的依赖，运行容器不在启动时安装依赖。

## 当前源码直接构建

```sh
docker build -t example:local .
docker compose up -d --build
docker compose ps
docker compose logs -f
docker compose down
```

上面前两行是两种选择。第一行用当前目录生成镜像，第二行按本地 compose.yaml 构建并启动。无需 .git、业务清单、已有 dist 或宿主编译环境。修改了应用源码但未提交时，本地镜像仍包含这些改动。`example:local` 是镜像标签。只在本项目的独立 Compose 实例执行 down。

前端端口 15010。源码及原生包构建需要项目支持的 Node.js 和 npm，原生运行需要 Nginx、jq、envsubst。PUBLIC_PATH 构建时确定。生产镜像部署时将公开的 runtime-config.json 放到 Compose 目录的父目录，或通过 FRONTEND_RUNTIME_CONFIG 指向绝对路径。通过生产环境文件指定容器可达的 API_PROXY_TARGET，按需配置 AGENT_PROXY_TARGET。

镜像构建上下文默认排除所有文件。修改构建脚本的本地依赖时，同步检查 `.dockerignore` 和 Dockerfile 的 `COPY`。构建阶段用 `scripts/check-bundle-budget.mjs` 和 `scripts/bundle-budget.mjs` 核验 Vite 清单与脚本大小，通过后才移除 `dist/.vite`。可运行 `node --test tests/project-shape.test.mjs` 离线核对镜像输入。

开发组合复用生产网页镜像时，将公开配置文件只读挂载到 `/app/dist/runtime-config.json`，保持 `APP_ENV=production`、`app.env=production`、`permissions.localDefaults=[]`。容器健康检查按构建时的站点前缀读取该配置，例如 `/tools/runtime-config.json`。此检查不验证上游服务是否就绪。

## Linux 运行

需要 Bash、flock、setsid、ps、curl、awk 及 GNU 核心工具。执行 `bash service.sh` 查看命令。安装、构建、验证、清理时先停服，构建不隐式执行测试。

```bash
bash service.sh install
bash service.sh verify
bash service.sh build production
bash service.sh run local
```

前台 run 用 Ctrl+C 停止。后台依次用 `bash service.sh start test`、`status`、`logs`、`restart local`、`stop`，每个动作都通过同一入口。logs 跟随最近 100 行，退出跟随不影响后台进程。身份不符时保留 .runtime 供排查。确认停止后用 `bash service.sh clean` 清理构建输出。

配置随 `startup.json` 声明。开发可复制 `.env.example` 到 `.env.local`。命令与进程 `APP_ENV` 必须一致。显式进程值优先，其次为组件当前环境文件、声明中的安全默认。生产只读显式指定的 `APP_ENV_FILE` 或纯进程注入。UTF-8 文件使用逐行字面量赋值，保留特殊字符，重复键、未闭合引号和文件内选择器会阻断启动。私有文件不得提交或打包。

## 业务项目身份

派生独立应用（React 配套 Java / Python 后端或轻量 Agent 服务）时，先完成后端标题、应用标识和 Cookie 路径配置，再按[接口同步说明](guide.md#派生后同步接口)用该项目的 OpenAPI 导出更新前端快照。发布前一并核对网页来源、服务端 Cookie 名和浏览器可见的 API 路径。

本模板带有 template.json。派生业务项目时保留它，再在本程序根目录创建 application.json 并随业务源码提交。示例中的 template、template_dir 和基线版本必须与采用时的 template.json 对应。commit 填采用的模板版本的完整 Git 提交标识，不能保留占位符。独立仓库 project_dir 为点，多程序仓填写相对仓库根的实际 POSIX 路径，例如 services/orders。

```json
{
  "name": "orders-app",
  "version": "1.2.0",
  "project_dir": ".",
  "template": "app-project-templates",
  "template_dir": "react-frontend-template",
  "baseline": {
    "version": "0.1.0",
    "commit": "<采用模板时的完整提交标识>"
  }
}
```

## 在 Linux 发布

发布端需要 Git、Python 3.10+ 及所选产物的构建工具。模板本身只能本地构建。正式发布先验证并提交业务代码，给该提交打业务版本标签（独立仓如 v1.2.0，多程序仓如 orders-app/v1.2.0）。检出标签对应提交，整个业务仓保持干净。未提交修改、版本不符或缺少清单都会终止发布，不会自动切换、清理或提交。仅从标签取本程序的必要文件。

```bash
python3 scripts/release.py v1.2.0 --artifact source --output ../delivery
python3 scripts/release.py v1.2.0 --artifact image --registry registry.example.com/team --output ../delivery
```

示例为独立仓，输出目录建议在仓外并支持硬链接。原生包为 orders-app-1.2.0-source.tar.gz。镜像发布需要 Docker，产生 orders-app-1.2.0.tar.gz 和 orders-app-1.2.0-compose/。替换示例镜像仓库前缀，凭据通过 Docker 自身管理。只有显式使用 --push 才访问镜像仓库推送，单独使用 --push 不导出离线镜像。不覆盖已有归档或部署目录。带 `--push` 时先查询远端版本，已有的同源镜像可复用，来源冲突或无法确认远端状态会中止。镜像仓库应启用版本标签不可覆盖策略，防止多个流水线同时发布同一版本。

## 在目标机运行

原生部署可以用业务源码或解压后的原生包。包内附有[原生运行说明](../deploy/source/README.md)。部署前准备独立生产配置，确保外部依赖就绪。按顺序执行以下命令，交付包中的静态文件或 JAR 可直接复用。

```bash
bash service.sh install production
bash service.sh check production
bash service.sh start production
bash service.sh status
```

需要 systemd 时先停止脚本后台实例，再按实际账户、程序名和绝对路径填写 deploy/source/app.service.in 的占位符。由管理员安装后托管 `bash service.sh run production`，不要重复后台启动。

镜像部署目标机只需 Docker 和 Compose v2（支持 --wait）。通过进程注入运行参数，或使用 APP_ENV_FILE 指定本服务可读的绝对路径。deploy.sh 按需载入 compose.file.yaml，只读挂载文件。只导入受信任的发布包。在版本对应的 Compose 目录中运行下列命令。

```bash
bash deploy.sh prepare --load ../orders-app-1.2.0.tar.gz
bash deploy.sh check
bash deploy.sh activate
```

使用仓库时将第一步换成 `bash deploy.sh prepare --pull`。端口映射通过 BIND_ADDRESS 和 HOST_PORT 调整，默认只绑定本机。部署脚本核验镜像标签、应用提交与模板基线，激活时再次预检。预检失败不切换。切换后未就绪则检查日志，使用上一版的镜像、部署目录和对应配置重复上述步骤。原生部署先用当前版本入口停服，再切回上一版并预检、启动。不要删除持久数据或修改数据库，回退并不保证零停机。

## 迁移与验证

升级前通过原版本的入口停止旧进程并保存可回退版本。原独立脚本按操作名改用 service.sh 或 service.ps1 子命令。停止使用 `publish.sh` 和 `DEPLOY_ROOT`，外部任务改为接收原生包或镜像交付目录。保留原部署目录，待验证新版本后由部署方处理。

独立复制时带上隐藏配置、依赖锁、脚本、Dockerfile、Compose 和 deploy/。不要复制依赖目录、运行状态或私有配置。Linux 使用 `python3 tests/ops/test_release.py` 验证发布边界，使用 `bash tests/ops/compose-smoke.sh` 单独验证隔离容器。冒烟测试需要 Docker、所需依赖源和可用的运行配置。
