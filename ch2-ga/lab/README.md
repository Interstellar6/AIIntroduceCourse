# 遗传算法 · 动手实验室

《人工智能导论》第 2 章的配套代码仓库。

**你写 Python，前端负责把结果画出来。** 前端已经给你调好了，不用你写一行网页代码——
你要做的是把 `homework/` 目录里那 **11 个 `# TODO`** 填上，然后看着自己写的算法一代一代进化。

```
    你写 Python  →  uv run python run.py  →  results/last-run.json  →  前端回放
      （算法）         （跑实验并导出）          （每一代的种群）        （看迭代过程）
```

---

## 30 秒开始

需要两样东西：**Python 3.9+** 和 **uv**（一个很快的 Python 环境管理器）。

```bash
# 1. 装 uv（macOS / Linux）
curl -LsSf https://astral.sh/uv/install.sh | sh

# 2. 拿到代码
git clone https://github.com/Interstellar6/AIIntroduceCourse.git
cd AIIntroduceCourse/ga/lab

# 3. 建好环境（本项目零依赖，这一步只是建一个干净的 .venv）
uv sync

# 4. 看看有哪些问题可以玩
uv run python run.py --list

# 5. 直接用参考实现跑一次，把结果导出来看看
uv run python run.py --solution --problem tsp --seed 7
```

然后在浏览器里打开 `playground/index.html`，切到 **「回放我的实验」**，
点「选择本地 JSON 文件」，选刚生成的 `results/last-run.json`。

> 不想装 uv 也行：把命令里的 `uv run python` 直接换成 `python3`，其它一字不改。
> 本项目只用标准库，没有任何第三方依赖。

---

## 三件事，别搞混

| | 谁写 | 在哪 | 干什么 |
|---|---|---|---|
| **文档站的三个问题页** | 老师写好了 | 课程文档站 2.5 / 2.6 / 2.7 | 讲**情景**（这道题在现实里长什么样）、**建模**（基因怎么设计、适应度怎么定义）、**解析思路**（做哪几组对照实验、预期什么数字） |
| **前端实验室** | 已经给你写好了 | `playground/` | 把上面的解析思路做成**一键实验**：点一下自动填参数、直接跑完、曲线上多一条可对比的线 |
| **遗传算法本体** | **你写** | `homework/` | 11 个 `# TODO`，就是这一章的全部作业 |

**推荐路径**：先在文档站读 2.5 / 2.6 / 2.7 的正文 → 点页面中段的
**「▶ 打开实验室」** → 实验室自动切到那道题，顶部「跟着文档做实验」
把文档里的对照实验列成按钮 → 一个个点过去，看曲线怎么变。

前端的「遗传算法」标签页里内置了一份 JS 版参考实现，那是**给你玩的**——
拖一下变异率看看多样性怎么塌，比读十页书都直观。
但你自己的实现是 Python，跑完导出成日志，在「回放我的实验」里看。

---

## 三档玩法

### 第一档 · 只玩，不写代码（10 分钟）

```bash
uv run python run.py --solution --demo     # 生成一份演示数据
```
浏览器打开 `playground/index.html` → 「回放我的实验」里已经有数据了。
再切到「遗传算法」页，把变异率拖到 0 跑一次，看多样性曲线怎么掉到 0。

### 第二档 · 做作业（这一章的正事）

```bash
uv run python homework/tests/run.py        # 现在是全红的，因为 TODO 还没写
```
打开 `homework/` 下的三个文件，按顺序填 TODO，每填一个就跑一次测试。
全部变绿之后，跑一次真实实验，导出到前端看。

作业说明在 **[homework/README.md](homework/README.md)**。

### 第三档 · 把参数关系搞清楚（作业三）

```bash
uv run python run.py --sweep mutation_rate --values 0,0.005,0.01,0.05,0.2 --runs 3
```
它会输出一张 markdown 表，并且把 5 条曲线一起导出。
在前端里把 5 条曲线叠起来看——这就是「调参」的真实样子：不是玄学，是控制变量实验。

---

## 仓库结构

```
ga/lab/
├── pyproject.toml / uv.lock      uv 管理的环境（零依赖）
├── run.py                        ★ 命令行入口：跑实验、导出可视化日志
├── logio.py                      日志格式（Python 和前端之间的约定）
├── index.html                    导航页
│
├── playground/                   ★ 可视化前端（已给你写好，不用改）
│   ├── index.html                四个标签页：遗传算法 / 回放我的实验 / 学习率与温度 / 怎么用
│   ├── playground.css
│   └── js/
│       ├── charts.js             零依赖 canvas 绘图
│       ├── render.js             四个问题各自的画法
│       ├── rng.js                可复现随机数
│       ├── problems.js           四个问题的 JS 参考实现
│       ├── ga-core.js            GA 的 JS 参考实现（互动页用的）
│       ├── shell.js              标签页 / 主题 / 缩放调度
│       ├── hyperlab.js           学习率 & 温度对照实验
│       ├── app.js                互动实验台
│       └── replay.js             回放你导出的日志
│
├── homework/                     ★ 你的作业（11 个 TODO）
│   ├── README.md                 作业总说明 + 提交指南
│   ├── problem_base.py           已给：问题基类 + OneMax + 函数极值
│   ├── hw1_ga_core/ga_core.py    作业一：6 个 TODO（遗传算法核心）
│   ├── hw2_problem/problems.py   作业二：3 个 TODO（露营打包 / 环球旅行 / OX）
│   ├── hw3_analysis/experiment.py 作业三：2 个 TODO（参数对照实验）
│   ├── hw3_analysis/report.md    作业三的实验报告模板
│   └── tests/run.py              自动测试：uv run python homework/tests/run.py
│
├── solutions/                    参考答案（交作业前别偷看）
├── results/                      导出的日志（前端读的就是这里）
└── docs/
    ├── cheatsheet.md             一页速查
    └── hyperparameters.md        超参数手册
```

---

## 命令速查

```bash
uv sync                                        # 建环境
uv run python run.py --list                    # 有哪些问题 / 参数
uv run python run.py                           # 跑一次（OneMax，seed 42）
uv run python run.py --problem tsp --seed 7    # 换问题
uv run python run.py --pm 0 --seed 42          # 关掉变异，看多样性怎么塌
uv run python run.py --sweep mutation_rate --values 0,0.01,0.05,0.2 --runs 3
uv run python run.py --demo                    # 生成前端演示数据
uv run python homework/tests/run.py            # 跑作业测试
uv run python homework/tests/run.py hw1        # 只测作业一
uv run python homework/tests/run.py --solution # 测参考答案（验证测试本身）
```

常用参数：`--pop` 种群规模 ｜ `--gens` 代数 ｜ `--pc` 交叉率 ｜ `--pm` 变异率 ｜
`--elite` 精英保留 ｜ `--selection` 选择策略 ｜ `--seed` 随机种子 ｜
`--snapshots` 存多少代快照 ｜ `--set key=value` 改任意配置项。

---

## 常见问题

**打开 `playground/index.html` 是白屏。**
先确认 `playground/js/` 下的 9 个 js 文件都在。用 `file://` 直接双击打开是支持的
（页面刻意避开了 ES module 和 fetch），但「选择本地 JSON 文件」在某些浏览器里
可能被安全策略拦住——那就用 `uv run python -m http.server` 起一个本地服务器再访问。

**「回放我的实验」里没有数据。**
先跑 `uv run python run.py` 生成 `results/last-run.json`，再点「选择本地 JSON 文件」。
或者直接点「加载内置演示数据」。

**跑 `run.py` 报 `TODO n 未实现`。**
那是故意的——作业还没写完。先 `uv run python homework/tests/run.py`。
想看参考实现就加 `--solution`。

**为什么前端不让我写？**
这一章的重点是算法本身。前端已经调好了，你的时间应该花在 `homework/` 里。

---

## 关于答案

`solutions/` 里有完整的参考实现。**卡住的时候看一眼其中一个 TODO 是可以的，
但看完要合上，自己把剩下的写完。** 抄一遍不会让你学会它。

---

## License

[Apache-2.0](LICENSE)
