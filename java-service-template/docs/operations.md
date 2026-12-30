# Java 独立服务运行说明

## 从源码开发

使用 JDK 17 和 Maven 3.9.x（构建镜像钉 17.0.20 / 3.9.16），默认使用 [`.mvn/maven-settings.xml`](../.mvn/maven-settings.xml) 中的阿里云 Maven Central 镜像，依赖缓存放在当前用户的 `.m2/repository`。Linux 需要 Bash、flock、setsid、curl、ps 和 /proc。Windows 使用同名动作，把 `bash service.sh` 换成 `./service.ps1`，只在 local、test 启动开发实例。

```bash
bash service.sh install
bash service.sh verify
bash service.sh build production
bash service.sh run local
```

前台用 Ctrl+C 结束。后台用 `bash service.sh start test`，通过 `status` 查看状态、`logs` 跟随日志。退出日志跟随不停止服务。更新代码用 `restart test`，停止用 `stop`。后台检查实际监听进程及 `/health`，停止前检查 PID、创建时间、目录和进程标记。身份不符时保留记录，不按端口停止未知进程。

`install` 编译主程序和测试，`verify` 执行平台契约和 Maven 测试。`build production` 强制打包，跳过测试编译和执行，生成 `dist/app.jar`、`startup.json` 和运行说明。停止后执行 `clean` 仅清理 target 和 dist，保留配置、日志和运行记录。

在 local 和 test 环境，`run`、`start`、`restart` 首次需要 JAR 时打包，之后只在主源码、资源、POM、工程 Maven 配置等构建输入变化，或 JAR 缺失、被替换、缺少复用记录时重新打包。重复 `start` 会保留已就绪的同一实例。改代码或运行配置后用 `restart local` 加载变更，只改 `.env.local` 无需打包。

## 配置与健康

配置随 `startup.json` 声明。开发可复制 `.env.example` 到 `.env.local`。命令与进程 `APP_ENV` 必须一致。显式进程值优先，其次为组件当前环境文件、声明中的安全默认。生产只读显式指定的 `APP_ENV_FILE` 或纯进程注入。UTF-8 文件使用逐行字面量赋值，保留特殊字符，重复键、未闭合引号和文件内选择器会阻断启动。私有文件不得提交或打包。

`GET /health` 返回 200 和 `{"status":"UP"}`。test 与 production 中示例和文档路径应返回 404。当前没有业务接口、认证组件、数据库或缓存。

## Linux 生产运行

正式原生包包含 `app.jar`、入口、Linux 脚本与生产默认值。目标机需 Java 17 运行时和上述系统工具，免装 Maven。在源码目录执行首条命令会编译，在交付包目录只检查已有 JAR。后台运行时将末条换为 `bash service.sh start production`。

```bash
bash service.sh install production
bash service.sh check production
bash service.sh run production
```

镜像从两个固定版本的构建阶段组合 JDK 与 Maven，运行层只保留 JRE、探针、配置检查和 JAR。构建时需要能拉取基础镜像、访问系统软件源和项目配置的阿里云 Maven Central 镜像。容器通过 `docker compose run --rm --no-deps app check` 检查配置和应用文件。

切换旧项目之前，用原版本命令确认并停止原实例，保留旧目录和外置配置。升级失败时用所属新版本的 `stop` 停止新实例，切回旧目录和配置后重新启动并检查健康。外部流水线需同步更新命令。

开发和测试的 /health 以 X-App-Project、X-App-Env、X-App-Service 标识项目、环境和模板，生产不发送。探针只用于匹配开发实例，不授予停服或业务权限。
