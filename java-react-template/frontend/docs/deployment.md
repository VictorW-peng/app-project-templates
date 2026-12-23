# 应用根路径与代理

前端只通过现有 `PUBLIC_PATH` 设置应用根，构建后不能靠修改 Nginx 改变根路径。值只能是 `/` 或由字母、数字、短横线、下划线组成的绝对路径；末尾斜线会自动补齐。拒绝 URL、重复斜线、点段、查询串和编码路径。

| 配置 | 页面 | 浏览器 API | 后端收到 |
| --- | --- | --- | --- |
| PUBLIC_PATH=/ | /app、/login | /api/login | /api/login |
| PUBLIC_PATH=/aiapp/orders/ | /aiapp/orders/app、/aiapp/orders/login | /aiapp/orders/api/login | /api/login |

Vite base、Router basename 和 apiClient baseUrl 使用同一规则。开发代理自动移除应用根并保留接口路径及查询参数。路由常量、数据库动态菜单及接口模块保留逻辑路径；上传与下载也使用 apiClient，不直接拼接 URL。API_PROXY_TARGET 是后端 origin（例如 http://127.0.0.1:8080），不重复包含 /api。

## Nginx 子路径示例

以下是供部署人员使用的 server 内配置片段，不由源码仓库自动安装。示例假定构建时 PUBLIC_PATH=/aiapp/orders/，将 dist 的内容放到 `/srv/www/aiapp/orders/`。上游及目录需按实际环境替换。

```nginx
root /srv/www;

location = /aiapp/orders {
    return 308 /aiapp/orders/;
}

location ^~ /aiapp/orders/api/ {
    proxy_pass http://127.0.0.1:8080/api/;
    proxy_set_header Host $host;
    proxy_set_header X-Real-IP $remote_addr;
    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    proxy_set_header X-Forwarded-Proto $scheme;
}

location ^~ /aiapp/orders/assets/ {
    try_files $uri =404;
}

location /aiapp/orders/ {
    try_files $uri $uri/ /aiapp/orders/index.html;
}
```

API location 必须独立于页面回退；后端 401/403/404 不能被替换成 index.html。生产根据上传限制和超时策略设置 client_max_body_size、proxy_read_timeout，避免前端允许的文件被代理提前拒绝。代理不承担业务权限认证。此示例没有开放管理探针、指标或生产 Swagger。

根路径部署将 dist 内容放到站点 root，使用 `/api/` 转发至后端 `/api/`，页面回退 `/index.html`，静态 assets 缺失返回 404。

## 验收

前端功能回归使用现有 Playwright 测试入口（Bash）：

```bash
npm run test:e2e -- tests/e2e/app.spec.ts
PLAYWRIGHT_PUBLIC_PATH=/aiapp/orders/ PLAYWRIGHT_PORT=18082 npm run test:e2e -- tests/e2e/subpath.spec.ts
# 验证实际生产静态产物，先按相同应用根构建，再由测试管理预览服务。
PUBLIC_PATH=/aiapp/orders/ npm run build
PLAYWRIGHT_PUBLIC_PATH=/aiapp/orders/ PLAYWRIGHT_SERVE=preview PLAYWRIGHT_PORT=18083 npm run test:e2e -- tests/e2e/subpath.spec.ts
```

测试端口必须空闲，测试进程自动管理自己的临时服务，不复用人工开发服务。测试使用模拟 API，覆盖前端路由和请求前缀，不等于真实 Nginx/Java/数据库验证。目标环境必须追加 Nginx 配置检查、深链接刷新、登录退出、权限错误、真实导入导出和缺失静态文件检查。
