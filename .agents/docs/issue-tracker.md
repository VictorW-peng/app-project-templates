# 本地 Markdown 任务管理

五个工程共用仓库根目录的 [.scratch/](../../.scratch/)。下列路径均相对于仓库根目录。

## 需求与实现任务

- 每项需求使用一个 `.scratch/<feature-slug>/` 目录。跨工程需求共用一份 `spec.md`，按工程或交付目标拆分任务。
- `/to-spec` 将需求规格写入 `spec.md`。`/to-tickets` 将每个任务单独写入 `issues/<NN>-<slug>.md`，从 `01` 开始，前置任务排在依赖它的任务之前。
- 在文件开头用 `Status:` 记录[分类标签](triage-labels.md)。任务用 `Blocked by:` 列出同一需求下的前置任务编号和标题，无依赖时填 `None`。
- 将评论和后续讨论追加到文件末尾的 `## Comments` 下。

技能要求发布时，在对应需求目录创建本地文件。读取任务时，按给定路径或当前需求目录内的编号查找。不同需求可以使用相同编号，无法确定需求时先确认目录。

## Wayfinder 探索任务

`/wayfinder` 使用独立的探索状态，分类标签不适用于这些任务。

1. 在 `.scratch/<effort>/map.md` 维护探索地图，记录笔记、已作决定和待澄清的问题。每个问题单独写入同目录下的 `issues/<NN>-<slug>.md`，从 `01` 开始。
2. 在任务开头用 `Type:` 标明 `research`、`prototype`、`grilling` 或 `task`，用 `Blocked by: NN, NN` 列出依赖。所有前置任务都标为 `resolved` 后才能领取。
3. 从未解决、未领取且无阻塞的任务中选取编号最小的一项，先写入 `Status: claimed` 并保存，再开始工作。
4. 完成后在 `## Answer` 下追加答案，将状态改为 `Status: resolved`，并在 `map.md` 的 `Decisions-so-far` 中追加结论摘要和任务链接。
