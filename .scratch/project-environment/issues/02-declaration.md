Status: done
Blocked by: None

# 02 五模板公开声明与私有边界

## What to build

声明 v2、中文样例、忽略规则及复制约定通过校验，保留业务输入，旧公开环境退役。

## Acceptance criteria

覆盖 A4、A5、A7。

- [x] 五份 v2 声明与样例通过初始化器校验，生成的三环境私有文件被 Git 忽略。见[本机开发验收](../verification.md#本机开发验收)。

### 原计划的验证范围

- 声明 v2、中文样例、忽略规则及复制约定通过校验，保留业务输入，旧公开环境退役。
- 用初始化器校验器读取五份模板，对照样例和真实 Git 索引，确认私有路径忽略生效。

## Comments

从 v1 失败起步，五份声明均通过初始化器 startup_contract.load 和 parse_env 样例默认值比对。python -B .scratch/project-environment/check_contract.py 两项通过，实际 Git 索引仅含五份 .env.example，私有路径均命中忽略。原公开环境与基线逐项相同后退役。派生组合和故障注入待验。
