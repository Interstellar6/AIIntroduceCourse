# results/ —— 实验产物

这个目录是 `run.py` 的默认输出位置。里面的文件都是**生成物**，不用手改。

```bash
uv run python run.py                              # → results/last-run.json (+ .js)
uv run python run.py --export results/my-run.json # → 换个名字
uv run python run.py --demo                       # → results/demo-log.json (+ .js)
```

## 为什么每个文件有两份（.json 和 .js）

| 文件 | 什么时候用 |
|---|---|
| `*.json` | 「回放我的实验」→ **选择本地 JSON 文件**（用 FileReader 读，`file://` 也能用） |
| `*.js` | 页面用 `<script src>` 直接引（`file://` 下浏览器不允许 fetch 本地文件，但允许加载脚本） |

`demo-log.js` 是唯一被提交进仓库的产物——前端「加载演示数据」按钮读的就是它。
其它文件都写在 `.gitignore` 里。

## 日志里有什么

一份日志可以装**多条**运行记录，每条包含：

- `problem`：问题定义（类型、基因长度、背包物品、城市坐标……）
- `config`：这次用的全部参数（包括随机种子）
- `history`：每一代的 `best / mean / worst / diversity`（曲线图用它）
- `snapshots`：**抽样的若干代**的整个种群（回放动画用它）
- `final_best`：最后的最优个体

快照是抽样存的：默认 30 个时间点、每个时间点最多 60 个个体。
种群和代数都很大的时候，全存下来日志会有几十兆，浏览器读不动。
想改就在 `run.py` 里调 `--snapshots` 和 `--snapshot-pop`。
