"""作业二 · 参考答案（自己写一个问题）

交作业之前请不要看这个文件。

实现方式：题目数据（20 件装备、41 个城市）就放在作业文件里，这里直接
继承过来，只把三个 TODO 补上 —— 这样数据只有一份，不会出现「参考答案
和作业文件用了不同的题目」这种事故。
"""
import math

from homework.hw2_problem import problems as _base
from homework.hw2_problem.problems import (      # noqa: F401  （方便别处引用）
    DEFAULT_GEAR, DEFAULT_CITIES, WEIGHT_LIMIT, VOLUME_LIMIT, GEAR_BEST,
    EARTH_RADIUS_KM, haversine,
)


# ---------------- TODO 1 ----------------

class Knapsack(_base.Knapsack):

    def fitness(self, genes):
        w = 0.0
        v = 0.0
        val = 0
        for i in range(len(genes)):
            if genes[i]:
                w += self.items[i][1]
                v += self.items[i][2]
                val += self.items[i][3]
        if w <= self.weight_limit and v <= self.volume_limit:
            return float(val)
        # 超限：按超出的量扣分。两个约束量纲不同（kg / L），
        # 所以用两个不同的系数；关键是它随超出量**连续递减**。
        over = max(0.0, w - self.weight_limit) * 6 + max(0.0, v - self.volume_limit) * 1.5
        return float(max(0.0, val - over))


# ---------------- TODO 2 ----------------

class TSP(_base.TSP):

    def fitness(self, genes):
        n = len(genes)
        total = 0.0
        for k in range(n):
            total += self.dist[genes[k]][genes[(k + 1) % n]]
        if not math.isfinite(total):
            return float("-inf")
        # 求最短路线 = 最大化「负的里程」
        return -total


# ---------------- TODO 3 ----------------

def order_crossover(parent_a, parent_b, rng):
    L = len(parent_a)
    if L < 2:
        return list(parent_a)
    i = rng.randrange(L)
    j = rng.randrange(L)
    lo, hi = min(i, j), max(i, j)
    child = [None] * L
    used = set()
    for k in range(lo, hi + 1):
        child[k] = parent_a[k]
        used.add(parent_a[k])
    idx = (hi + 1) % L
    for k in range(L):
        gene = parent_b[(hi + 1 + k) % L]
        if gene not in used:
            child[idx] = gene
            used.add(gene)
            idx = (idx + 1) % L
    return child


def knapsack(gear=None, weight_limit=WEIGHT_LIMIT, volume_limit=VOLUME_LIMIT):
    return Knapsack(gear, weight_limit, volume_limit)


def tsp(cities=None):
    return TSP(cities)
