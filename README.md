# 人工智能导论 · 实操手册

「人工智能导论」的配套材料，分两章。

**第 1 章 · 大模型与智能体**：一节课讲原理，两节课动手装。做完之后，你手上会有一个能读写文件、能跑命令、能自己发现错误并修正的 AI。

**第 2 章 · 遗传算法**：换一条路——不调别人的模型了，你自己从零写一个会进化的算法。先讲透五个部件，再拿**三个真实问题**练手（露营打包 / 环球旅行 / 函数极值）——每个问题在文档里讲清情景、建模和解析思路，页面中段给一个按钮跳进可视化实验室一键跑对照实验，最后用 **Python** 把核心代码自己写一遍（11 个 `# TODO`），推到自己的 GitHub 仓库。

## 🌐 在线看

**<https://interstellar6.github.io/AIIntroduceCourse/>**

手机、平板、电脑都能打开。建议先看首页的「这套材料怎么用」。

> 想离线看也行：把整个仓库下载下来，双击 `index.html` 就能用——**所有页面都不依赖网络、不加载任何外部资源**。

**第 2 章的动手实验室**（单独一个纯静态页面，双击就能跑）：
<https://interstellar6.github.io/AIIntroduceCourse/ch2-ga/lab/playground/>

---

## 📖 内容结构

| 部分 | 讲什么 |
|---|---|
| **开始** | [这套材料怎么用](index.html) · [先说说 vibe coding](ch1-llm/c-vibe.html) |
| **第 1 章 · 原理**（第 1 节课） | [模型与 Agent](ch1-llm/c-agent.html) · [怎么跟 Agent 说话](ch1-llm/c-prompt.html) · [会话与上下文](ch1-llm/c-session.html) · [三种经典范式](ch1-llm/c-paradigms.html) · [Agent 循环](ch1-llm/c-loop.html) · [Harness](ch1-llm/c-harness.html) · [怎么用 Skill](ch1-llm/c-skills.html) · [工具地图](ch1-llm/c-tools.html) |
| **第 1 章 · 动手**（第 2–3 节课） | [买 API](ch1-llm/api.html) → [装 Node](ch1-llm/node.html) → 装 DeepSeek Harness / Claude Code / Codex / cc-switch |
| **第 2 章**（第 4–5 节课） | [遗传算法求解 TSP · 课堂任务](ch2-ga/index.html)：题目与基线 · 八个步骤与五个部件 · playground 怎么用 · 提交格式与评分标准 |
| **第 3 章** | [图搜索 · 原理与扩展](ch3-search/theory.html) · [搜索可视化器](ch3-search/index.html)：六种路径算法 + Prim / Kruskal |
| **第 4 章**（实验 3） | [知识表达与推理 · 医疗诊断](ch4-kr/index.html) · [贝叶斯网络 / 决策树 playground](ch4-kr/playground.html) |
| **其他** | [想用别的模型](misc/relay.html) · [练习任务](misc/tasks.html) |
| **帮助** | [排错 · 术语 · 命令速查](misc/help.html) |

第 1 章里每个工具都有 **macOS / Windows 两套命令**，页面右上角可以一键切换，不用自己猜哪条命令该改。
第 2 章只用 `python3`，两个系统上是同一份命令，所以不用切。

---

## 🧬 第 2 章：自己写遗传算法解 TSP

课堂任务是**学生自己写一个遗传算法求解旅行商问题（TSP）**：仅用 Python 标准库，
跑通 41 城实例并赢过最近邻贪心基线（90 938 km），再做控制变量实验比较不同策略与参数。

老师的对照实验室是单独一份代码（网页版 + Jupyter 版，单步运行、可换策略、可调超参数），
用来观察「每代谁和谁配对、交叉切在哪、变异打中哪些位点」，**不是作业答案**。
作业要求、提交格式（邮件主题与压缩包同名）和评分标准见 [第 2 章](ch2-ga/index.html)。

### 交什么

- **必须**：课程报告（`.docx`），其余格式自由。
- 可选：代码、实验结果（曲线 / JSON / 录屏），放进压缩包或直接给 GitHub 仓库链接。

邮件主题与压缩包**同名**：`25050101-张三-ai工具使用/遗传算法实现TSP问题/后续其他作业`。

---

## ✏️ 练习任务

第 1 章做完之后，把简要成果写成一个 Issue 交上来：

**👉 [点这里提交作业](https://github.com/Interstellar6/AIIntroduceCourse/issues/new)**

标题写 `作业 · 你的姓名`，正文按 [任务页](tasks.html) 里的模板填。

第 2 章的作业走**邮件 + 压缩包**（同名主题），不交 Issue——见 [第 2 章](ch2-ga/index.html)。

---

## 📁 仓库里还有什么

```
.
├── index.html                     手册首页
├── ch1-llm/                       第 1 章：大模型与智能体（15 页）
├── ch2-ga/                        第 2 章：遗传算法
│   └── lab/                       ★ 动手仓库（独立可用）
│       ├── playground/            可视化前端（纯静态，零依赖）
│       ├── homework/              学生作业：11 个 TODO + 自动测试
│       ├── solutions/             参考答案
│       └── run.py                 跑实验并把结果导出成可视化日志
├── ch3-search/                    第 3 章：图搜索（原理页 + 可视化器）
├── ch4-kr/                        第 4 章：知识表达（实验说明 + playground）
├── misc/                          帮助、其他模型、练习任务
├── assets/                        文档站样式与脚本
├── slides/                        课堂用的幻灯片（第 1 章早期版本，带讲稿备注）
├── 参考资料/                       事实核查材料（带逐条来源链接与「未核实」标注）
└── 备课说明.md                     教师备课说明
```

`slides/` 和 `参考资料/` 是给老师备课用的，学生不需要看。

---

## ⚠️ 关于资料的真实性

第 1 章的事实（模型名字、接口地址、安装命令、价格）核对日期是 **2026 年 9 月 18 日**。

这个领域半年前的材料就可能失效——网上现在还有大量教程在用已经停用的模型名。**如果你发现哪一步和官方文档对不上，以官方文档为准，不要以这份手册为准。**

最典型的一条：`deepseek-chat` 和 `deepseek-reasoner` 这两个模型名已经在 2026 年 7 月 24 日停止使用，现在要用 `deepseek-flash` 或 `deepseek-v4-pro`。

第 2 章讲的是 1975 年就定型的东西，不存在过期问题；代码里出现的每一个数字（最优值、基线长度、收敛代数）都是当场跑出来的。

---

## 📄 License

[Apache-2.0](LICENSE)
