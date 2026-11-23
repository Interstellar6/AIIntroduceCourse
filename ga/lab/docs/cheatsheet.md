# 一页速查

## 命令

```bash
cd ga/lab
uv sync                                            # 建环境（零依赖，很快）

uv run python run.py --list                        # 有哪些问题 / 参数
uv run python run.py                               # 跑一次
uv run python run.py --problem tsp --seed 7        # 换问题
uv run python run.py --pm 0 --seed 42              # 关掉变异
uv run python run.py --sweep mutation_rate --values 0,0.01,0.05,0.2 --runs 3
uv run python run.py --demo                        # 生成前端演示数据
uv run python run.py --solution ...                # 用参考实现跑

uv run python homework/tests/run.py                # 跑作业测试
uv run python homework/tests/run.py hw1            # 只测作业一
uv run python homework/tests/run.py --solution     # 测参考答案
```

## 五个部件

| 部件 | 干什么 | 本课程的实现 |
|---|---|---|
| **编码** | 把解写成一串基因 | 二进制 / 实数 / 排列 |
| **适应度** | 给每个解打分，**越大越好** | 最小化问题要返回负值 |
| **选择** | 按分挑父母 | 轮盘赌 / 锦标赛 / 排名 |
| **交叉** | 两个父代交换片段（唯一的「大改动」） | 单点 / 两点 / 均匀 / 算术 / OX |
| **变异** | 随机小幅扰动（唯一的新信息源） | 位翻转 / 高斯 / 反转一段 |

还有第六件事：**精英保留**——把最好的几个原样复制到下一代，不参与交叉变异。

## 一代的流程

```
评分 → 精英保留 → 选择父母 → 交叉 → 变异 → 新的种群 → 回到评分
        ↑ 不产生新信息 ┘      ↑ 只有这两步产生新信息
```

## 编码决定一切

| 编码 | 适合 | 变异怎么做 | 交叉怎么做 |
|---|---|---|---|
| 二进制 | 0/1 决策、子集选择 | 位翻转 | 单点 / 两点 / 均匀 |
| 实数 | 连续参数优化 | 加高斯噪声 | 算术（BLX-α） |
| 排列 | TSP、调度 | **反转一段**（不是交换！） | **OX**（单点会产生重复城市） |

## 关键公式

- 轮盘赌概率：`p_i = f_i / Σf`（有负数就先整体平移）
- 线性排名权重：`w[i] = η − (η−1)·2i/(n−1)`，η ∈ [1,2] 是选择压力
- 高斯变异：`x' = clamp(x + N(0, σ), lo, hi)`，`σ = 变异强度 × (hi − lo)`
- 成本：总适应度评价次数 ≈ `代数 × 种群规模`

## 作业的 11 个空

| 作业 | 文件 | 空 |
|---|---|---|
| 一 | `homework/hw1_ga_core/ga_core.py` | `init_individual` `evaluate` `select` `crossover` `mutate` `evolve_once` |
| 二 | `homework/hw2_problem/problems.py` | `Knapsack.fitness` `TSP.fitness` `order_crossover` |
| 三 | `homework/hw3_analysis/experiment.py` | `sweep` `summarize` |

## 六个最容易踩的坑

1. `rng.shuffle(lst)` **原地打乱并返回 `None`**，别写 `genes = rng.shuffle(genes)`。
2. 排列编码**忘了打乱初值** → 所有个体都是同一条路线，多样性恒为 0。
3. 最小化问题**忘了取负号** → 算法努力帮你找最差的解。
4. 背包**超限就返回 0** → 地形被压平，搜索没有梯度。（注意本课程的背包有重量、体积**两个**限制）
5. 轮盘赌**不处理负适应度** → 权重和 <= 0，退化成均匀随机（或直接报错）。
6. **不固定随机种子** → 两次结果不同，什么结论都得不出来。

## 读图三句话

1. 最优曲线和平均曲线**之间的差距** = 种群有多分散。
2. 曲线**早早平掉但值不高** = 早熟收敛，去看多样性。
3. 多样性**贴到 0** 之后，最优曲线基本不可能再涨。
