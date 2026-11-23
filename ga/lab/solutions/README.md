# solutions/ —— 参考答案

**交作业之前请不要看这个目录。**

| 文件 | 对应作业 |
|---|---|
| `ga_core.py` | 作业一 · 遗传算法核心 |
| `problems.py` | 作业二 · 露营打包（二维背包）/ 环球旅行（TSP）/ OX |
| `experiment.py` | 作业三 · 参数对照实验 |

## 怎么用它

### 1. 测试参考答案（验证测试本身没写错）

```bash
cd ga/lab
uv run python homework/tests/run.py --solution
```

这个必须全绿。如果它红了，是测试的问题，不是你的问题。

### 2. 先看效果再动手

还没写代码的时候，可以先跑参考实现看看长什么样：

```bash
uv run python run.py --solution --problem tsp --seed 7
uv run python run.py --solution --demo
```

然后用浏览器打开 `playground/index.html` → 「回放我的实验」。

### 3. `ga_core.py` 的实现方式

它**只写了六个函数**，然后把它们「装回」骨架模块
`homework/hw1_ga_core/ga_core.py`：

```python
_base.init_individual = init_individual
_base.evaluate = evaluate
...
```

Python 在调用时从模块全局字典里查函数名，所以替换之后，
骨架里的 `Engine.reset` / `Engine.step` 调用的就是参考实现。

这样做的好处是：骨架里已经给你的那些代码（统计量、多样性、主循环）
一个字都没改动，参考答案和作业文件不会走样。
