# 源码构建与正式交付

以下命令均在前端工程根目录执行。Windows 原生入口见 [Windows 运维说明](../scripts/windows/README.md)。源码可独立复制；构建机需具备基础镜像与项目配置的依赖源访问能力，运行容器不在启动时安装依赖。

## 当前源码直接构建

```bash
docker build -t example:local .
docker compose up -d --build
docker compose ps
docker compose logs -f
docker compose down
```

`docker build` 仅从当前工作区构建镜像，`docker compose up -d --build` 会按本地 `compose.yaml` 构建并启动隔离实例。两者均无需 `.git`、`application.json`、预构建 `dist/` 或宿主机 Node 环境，且包含当前未提交的源码改动。执行 `down` 时请确保处于本工程目录。

- 前端默认端口 `15010`，`PUBLIC_PATH` 在构建阶段确定。源码与原生包构建需要项目要求的 Node.js 与 npm；原生生产运行依赖 Nginx、`jq` 与 `envsubst`。
- 生产容器部署时，将公开的 `runtime-config.json` 放在 Compose 目录的父目录，或通过 `FRONTEND_RUNTIME_CONFIG` 指定绝对路径；通过生产环境配置注入容器可达的 `API_PROXY_TARGET`（以及可选的 `AGENT_PROXY_TARGET`）。
- `.dockerignore` 默认排除全部文件并采用白名单放行。修改构建脚本的本地依赖时，须同步检查 `.dockerignore` 与 `Dockerfile` 中的 `COPY` 清单。构建阶段会调用 `scripts/check-bundle-budget.mjs` 与 `scripts/bundle-budget.mjs` 核验打包体积，通过后移除 `dist/.vite`；本地可运行 `node --test tests/project-shape.test.mjs` 离线核对镜像输入。
- 多组件开发组合复用生产网页镜像时，将公开配置文件只读挂载到 `/app/dist/runtime-config.json`，并保持 `APP_ENV=production`、`app.env=production`、`permissions.localDefaults=[]`。容器健康检查按构建前缀读取该配置（如 `/tools/runtime-config.json`），仅反映前端站点自身存活，不代表上游后端就绪。

## Linux 原生命令

Linux 原生脚本需要 Bash、`flock`、`setsid`、`ps`、`curl`、`awk` 及 GNU 核心工具，直接执行 `bash service.sh` 可查看完整子命令。安装、构建、验证与清理前请先停服；`build` 不会隐式执行测试。

```bash
bash service.sh install
bash service.sh verify
bash service.sh build production
bash service.sh run local
```

前台 `run` 按 Ctrl+C 停止；后台管理依次使用 `start`、`status`、`logs`（跟随最近 100 行，Ctrl+C 仅退出跟踪）、`restart` 与 `stop`。进程身份核验不符时会保留 `.runtime/` 供排查；确认停服后可执行 `bash service.sh clean` 清理构建输出。

环境配置由 `startup.json` 声明（开发样例见 `.env.example`），命令与进程 `APP_ENV` 须保持一致，按“进程显式值 > 当前环境私有文件 > 声明安全默认值”优先级生效；生产环境只读取进程注入或显式指定的 `APP_ENV_FILE`，私有文件不得提交或打包。

## 业务项目身份

派生完整 Web 应用时，请先完成后端标题、应用标识与 Cookie 路径配置，再按 [接口同步说明](guide.md#派生后同步接口) 使用派生后端的 OpenAPI 导出更新前端快照，并在发布前统一核对网页来源、服务端 Cookie 名称与浏览器可见 API 路径。

本模板自带 `template.json`。派生业务项目时保留该文件，并在本工程根目录创建 `application.json` 随业务源码提交：其中 `template`、`template_dir` 与 `baseline.version` 须与采用时的 `template.json` 一致，`baseline.commit` 填写完整 Git 提交哈希。单仓应用 `project_dir` 填 `.`，多程序仓填写相对仓库根的 POSIX 路径（如 `services/orders`）：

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

## 在 Linux 正式发布

发布机需具备 Git、Python 3.10+ 及对应产物的构建工具。模板本身仅用于本地构建；正式发布前须验证并提交业务代码、打上业务版本标签（单仓如 `v1.2.0`，多程序仓如 `orders-app/v1.2.0`），并检出该标签对应的干净工作区。工作区不干净、版本不符或缺少清单都会中止发布，脚本不会自动切换分支、清理或提交，仅从标签导出必要文件：

```bash
python3 scripts/release.py v1.2.0 --artifact source --output ../delivery
python3 scripts/release.py v1.2.0 --artifact image --registry registry.example.com/team --output ../delivery
```

- 建议将 `--output` 指向仓库外目录。原生交付包名为 `orders-app-1.2.0-source.tar.gz`；镜像发布依赖 Docker，产出离线镜像包 `orders-app-1.2.0.tar.gz` 与部署目录 `orders-app-1.2.0-compose/`。
- 镜像仓库凭据由 Docker 自身管理。仅显式传入 `--push` 时才推送镜像仓库（且不再导出离线 tar 包）；推送前会查询远端同版本标签，同源可复用，来源冲突或无法确认状态则中止。建议仓库开启不可变标签策略。脚本绝不覆盖已存在的归档或部署目录。

## 在目标机运行与回退

### 原生部署

原生部署可使用业务源码或解压后的原生包（包内附带 [原生运行说明](../deploy/source/README.md)）。准备好独立生产配置并确认外部依赖就绪后依次执行（交付包中的静态资源可直接复用）：

```bash
bash service.sh install production
bash service.sh check production
bash service.sh start production
bash service.sh status
```

如需由 `systemd` 托管，请先停止脚本后台实例，按实际账号、程序名与绝对路径填写 `deploy/source/app.service.in` 模板，安装后托管 `bash service.sh run production`，避免重复后台启动。

### 镜像部署

目标机只需 Docker 与 Compose v2（支持 `--wait`）。通过进程环境变量注入运行参数，或设置 `APP_ENV_FILE` 指向服务可读的绝对路径（`deploy.sh` 会按需载入 `compose.file.yaml` 只读挂载）。在版本对应的 Compose 目录执行：

```bash
bash deploy.sh prepare --load ../orders-app-1.2.0.tar.gz
bash deploy.sh check
bash deploy.sh activate
```

从镜像仓库拉取时，将第一步改为 `bash deploy.sh prepare --pull`。端口映射可通过 `BIND_ADDRESS` 与 `HOST_PORT` 调整（默认仅绑定本机）。`deploy.sh` 会核验镜像标签、应用提交与模板基线，并在激活时再次预检，预检失败不切换。

### 回退与发布验证

切换后若未就绪，请先排查日志，再使用上一版本的镜像/部署目录（或原生旧目录）与对应配置重新预检并启动；回退不删除持久数据或修改数据库，且不保证零停机。

在 Linux 环境可单独运行 `python3 tests/ops/test_release.py` 验证发布边界，或运行 `bash tests/ops/compose-smoke.sh` 进行隔离容器冒烟测试（需 Docker、依赖源与可用运行配置）。
