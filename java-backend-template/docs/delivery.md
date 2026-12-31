# 源码构建与正式交付

以下命令均在 Java 后端工程根目录执行。Windows 原生入口见 [Windows 运维说明](../scripts/windows/README.md)。源码可独立复制；构建主机需具备基础镜像与 Maven 依赖源访问能力，运行容器不在启动时安装依赖。

新库初始化与版本升级请先阅读 [首次启动与数据库交付](startup.md)：投递核准的 `DATABASE_TARGET_DIR`，生产环境由独立迁移或显式启动任务准备结构，再按需开通首管；离线交付包会保留 `startup.json` 与 `dba-review` 供复核修订。

## 当前源码直接构建

```bash
docker build -t example:local .
docker compose up -d --build
docker compose ps
docker compose logs -f
docker compose down
```

`docker build` 直接从当前工作区编译并生成镜像，`docker compose up -d --build` 会按本地 `compose.yaml` 构建并启动隔离实例。两者均无需 `.git`、`application.json`、预编译 JAR 或宿主机 JDK/Maven，且包含当前未提交改动。执行 `down` 时请确保处于本工程目录。

应用默认监听端口 `15011`，就绪探针为 `/api/actuator/health/readiness`。源码编译与打包要求 JDK 17、Maven 3.9.x（构建镜像固定 `17.0.20` / `3.9.16`），运行时需要 Java 17。运行前请注入生产数据库、`TOKEN_SECRET` 与所选缓存配置；容器通过 `/app/data` 持久化上传文件，须确保运行用户 `10001` 可写。

## Linux 原生命令

Linux 原生脚本需要 Bash、`flock`、`setsid`、`ps`、`curl`、`awk` 及 GNU 核心工具，直接执行 `bash service.sh` 可查看全部子命令。安装、构建、验证与清理前请先停服，`build` 不隐式运行测试：

```bash
bash service.sh install
bash service.sh verify
bash service.sh build production
bash service.sh run local
```

前台 `run` 按 Ctrl+C 停止；后台管理依次使用 `start`、`status`、`logs`（跟随最近 100 行，Ctrl+C 仅退出跟踪）、`restart` 与 `stop`。进程身份核验不符时会保留 `.runtime/` 供排查；确认停服后可执行 `bash service.sh clean` 清理构建输出。

环境配置由 `startup.json` 声明（开发样例见 `.env.example`），命令与进程 `APP_ENV` 须一致，按“进程显式值 > 当前环境私有文件 > 声明安全默认值”生效；生产环境只读取进程注入或显式指定的 `APP_ENV_FILE`，私有文件不得提交或打包。

## 业务项目身份

本模板自带 `template.json`。派生业务项目时保留该文件，并在工程根目录创建 `application.json` 随业务源码提交：其中 `template`、`template_dir` 与 `baseline.version` 须与采用时的 `template.json` 一致，`baseline.commit` 填写完整 Git 提交哈希。单仓应用 `project_dir` 填 `.`，多程序仓填写相对仓库根的 POSIX 路径（如 `services/orders`）：

```json
{
  "name": "orders-app",
  "version": "1.2.0",
  "project_dir": ".",
  "template": "app-project-templates",
  "template_dir": "java-backend-template",
  "baseline": {
    "version": "0.1.0",
    "commit": "<采用模板时的完整提交标识>"
  }
}
```

## 在 Linux 正式发布

发布端需具备 Git、Python 3.10+ 及对应产物的构建工具。模板本身仅支持本地构建；正式发布前须验证并提交业务代码、打上业务版本标签（单仓如 `v1.2.0`，多程序仓如 `orders-app/v1.2.0`），并检出该标签对应的干净工作区。工作区不干净、版本不符或缺少清单均会中止发布，脚本不会自动切换分支、清理或提交，仅从标签提取必要文件：

```bash
python3 scripts/release.py v1.2.0 --artifact source --output ../delivery
python3 scripts/release.py v1.2.0 --artifact image --registry registry.example.com/team --output ../delivery
```

- 建议将 `--output` 指向仓库外目录。原生交付包为 `orders-app-1.2.0-source.tar.gz`；镜像发布依赖 Docker，产出离线镜像包 `orders-app-1.2.0.tar.gz` 与部署目录 `orders-app-1.2.0-compose/`。
- 镜像仓库凭据由 Docker 自身管理。仅显式传入 `--push` 时才推送镜像仓库（且不再导出离线 tar 包）；推送前会查询远端同版本标签，同源可复用，来源冲突或无法确认状态则中止。建议仓库开启不可变标签策略。脚本不覆盖已有归档或部署目录。

## 在目标机运行与回退

### 原生部署

原生部署可使用业务源码或解压后的原生包（包内附带 [原生运行说明](../deploy/source/README.md)）。准备好独立生产配置并确认外部依赖就绪后依次执行（交付包内的 `app.jar` 可直接复用）：

```bash
bash service.sh install production
bash service.sh check production
bash service.sh start production
bash service.sh status
```

如需由 `systemd` 托管，先停止脚本后台实例，按实际账号、程序名与绝对路径填写 `deploy/source/app.service.in` 模板，安装后托管 `bash service.sh run production`，避免重复后台启动。

### 镜像部署

目标机只需 Docker 与 Compose v2（支持 `--wait`）。通过进程环境变量注入运行参数，或设置 `APP_ENV_FILE` 指向服务可读的绝对路径（`deploy.sh` 按需载入 `compose.file.yaml` 只读挂载）。在版本对应的 Compose 目录执行：

```bash
bash deploy.sh prepare --load ../orders-app-1.2.0.tar.gz
bash deploy.sh check
bash deploy.sh activate
```

从镜像仓库拉取时，将第一步改为 `bash deploy.sh prepare --pull`。端口映射可通过 `BIND_ADDRESS` 与 `HOST_PORT` 调整（默认仅绑定本机）。`deploy.sh` 会核验镜像标签、应用提交与模板基线，并在激活时再次预检，预检失败不切换。

### 回退与发布验证

切换后若未就绪，请先排查日志，再使用上一版本的镜像/部署目录（或原生旧目录）与对应配置重新预检并启动；回退不删除持久数据或修改数据库，且不保证零停机。

在 Linux 环境可运行 `python3 tests/ops/test_release.py` 验证发布边界，或运行 `bash tests/ops/compose-smoke.sh` 进行隔离容器冒烟测试（需 Docker、依赖源与可用运行配置）。
