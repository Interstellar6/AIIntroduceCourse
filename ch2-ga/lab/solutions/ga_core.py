"""作业一 · 参考答案（遗传算法核心）

交作业之前请不要看这个文件。
如果你已经想了半小时还没思路，可以看其中**一个** TODO 的实现，
然后合上它，自己把剩下的写完 —— 那才算你的。

实现方式说明：这里只写了六个函数，然后把它们「装回」骨架模块
`homework/hw1_ga_core/ga_core.py`。因为 Python 的函数名是在调用时
从模块全局里查的，替换之后 Engine 主循环调用的就是下面这几个实现。
这样做的好处是：骨架里那些已经给你的代码（统计量、多样性、主循环）
一个字都没有改动，参考答案和作业文件不会走样。
"""
from homework.hw1_ga_core import ga_core as _base

clamp = _base.clamp
merge_config = _base.merge_config
by_fitness_desc = _base.by_fitness_desc
to_fitness = _base.to_fitness
order_crossover = _base.order_crossover
diversity = _base.diversity
compute_stats = _base.compute_stats
DEFAULTS = _base.DEFAULTS


# ---------------- TODO 1 ----------------

def init_individual(problem, rng):
    genes = [problem.init_gene(rng, i) for i in range(problem.gene_length)]
    if problem.kind == "permutation":
        rng.shuffle(genes)          # ★ 原地打乱，返回 None
    genes = problem.repair(genes)
    return {"genes": genes, "fitness": float("-inf")}


# ---------------- TODO 2 ----------------

def evaluate(problem, individual):
    individual["fitness"] = to_fitness(problem.fitness(individual["genes"]))
    return individual["fitness"]


# ---------------- TODO 3 ----------------

def select(population, config, rng):
    n = len(population)
    mode = config.get("selection") or "tournament"

    if mode == "roulette":
        mn = min(ind["fitness"] for ind in population)
        if mn == float("-inf"):
            mn = 0.0
        shift = -mn if mn < 0 else 0.0
        weights = []
        for ind in population:
            w = ind["fitness"] + shift
            if not (w > 0):
                w = 0.0
            weights.append(w)
        total = sum(weights)
        if total <= 0:
            return population[rng.randrange(n)]
        r = rng.random() * total
        acc = 0.0
        for i in range(n):
            acc += weights[i]
            if r < acc:
                return population[i]
        return population[n - 1]

    if mode == "rank":
        if n == 1:
            return population[0]
        pressure = clamp(float(config.get("rank_pressure") or 1.8), 1.0, 2.0)
        ordered = sorted(population, key=by_fitness_desc)
        weights = []
        for i in range(n):
            w = pressure - (pressure - 1.0) * 2.0 * i / (n - 1)
            weights.append(w if w > 0 else 0.0)
        total = sum(weights)
        if total <= 0:
            return ordered[rng.randrange(n)]
        r = rng.random() * total
        acc = 0.0
        for i in range(n):
            acc += weights[i]
            if r < acc:
                return ordered[i]
        return ordered[n - 1]

    # 默认：锦标赛
    k = int(config.get("tournament_size") or 3)
    k = max(2, min(k, n))
    best = population[rng.randrange(n)]
    for _ in range(k - 1):
        cand = population[rng.randrange(n)]
        if cand["fitness"] > best["fitness"]:
            best = cand
    return best


# ---------------- TODO 4 ----------------

def crossover(parent_a, parent_b, problem, config, rng):
    a = parent_a["genes"]
    b = parent_b["genes"]
    L = len(a)

    if rng.random() >= config["crossover_rate"] or L < 2:
        return [list(a), list(b)]

    kind = config.get("crossover_type") or "auto"
    if kind == "auto":
        if problem.kind == "permutation":
            kind = "ox"
        elif problem.kind == "real":
            kind = "arithmetic"
        else:
            kind = "single"

    if kind == "ox":
        return [order_crossover(a, b, rng), order_crossover(b, a, rng)]

    if kind == "arithmetic":
        lo, hi = problem.bounds or (0.0, 1.0)
        c1, c2 = [], []
        for i in range(L):
            alpha = rng.uniform(-0.25, 1.25)
            c1.append(clamp(a[i] + alpha * (b[i] - a[i]), lo, hi))
            c2.append(clamp(b[i] + alpha * (a[i] - b[i]), lo, hi))
        return [c1, c2]

    if kind == "uniform":
        c1, c2 = [], []
        for i in range(L):
            if rng.random() < 0.5:
                c1.append(a[i]); c2.append(b[i])
            else:
                c1.append(b[i]); c2.append(a[i])
        return [c1, c2]

    if kind == "two":
        p1 = 1 + rng.randrange(L - 1)
        p2 = 1 + rng.randrange(L - 1)
        while p2 == p1:
            p2 = 1 + rng.randrange(L - 1)
        lo, hi = min(p1, p2), max(p1, p2)
        return [a[:lo] + b[lo:hi] + a[hi:], b[:lo] + a[lo:hi] + b[hi:]]

    cut = 1 + rng.randrange(L - 1)
    return [a[:cut] + b[cut:], b[:cut] + a[cut:]]


# ---------------- TODO 5 ----------------

def mutate(genes, problem, config, rng):
    g = list(genes)
    L = len(g)
    pm = config["mutation_rate"]

    if problem.kind == "permutation":
        for i in range(L):
            if rng.random() >= pm:
                continue
            j = rng.randrange(L)
            if j == i:
                continue
            lo, hi = min(i, j), max(i, j)
            g[lo:hi + 1] = reversed(g[lo:hi + 1])
    elif problem.kind == "real":
        lo, hi = problem.bounds or (0.0, 1.0)
        sigma = (config.get("mutation_strength") or 0.2) * (hi - lo)
        for i in range(L):
            if rng.random() < pm:
                g[i] = clamp(g[i] + rng.gauss(0.0, 1.0) * sigma, lo, hi)
    else:
        for i in range(L):
            if rng.random() < pm:
                g[i] = 0 if g[i] else 1

    return problem.repair(g)


# ---------------- TODO 6 ----------------

def evolve_once(problem, population, config, rng):
    n = int(config["population_size"])
    ordered = sorted(population, key=by_fitness_desc)

    elite = max(0, min(int(config.get("elitism") or 0), len(ordered), n))
    kids = [{"genes": list(ordered[i]["genes"]), "fitness": ordered[i]["fitness"]}
            for i in range(elite)]

    while len(kids) < n:
        pa = select(population, config, rng)
        pb = select(population, config, rng)
        for child_genes in crossover(pa, pb, problem, config, rng):
            if len(kids) >= n:
                break
            ind = {"genes": mutate(child_genes, problem, config, rng),
                   "fitness": float("-inf")}
            evaluate(problem, ind)
            kids.append(ind)

    return kids[:n]


# ---------------- 装回骨架模块 ----------------
# Python 在调用时从模块全局字典里查函数名，所以替换掉这六个名字之后，
# Engine 主循环（reset / step）调用的就是我们上面的实现。

_base.init_individual = init_individual
_base.evaluate = evaluate
_base.select = select
_base.crossover = crossover
_base.mutate = mutate
_base.evolve_once = evolve_once

Engine = _base.Engine


def create_engine(user_config):
    return _base.create_engine(user_config)
