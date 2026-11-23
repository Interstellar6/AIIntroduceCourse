"""把一次 GA 运行导出成可视化前端能读的日志。

为什么需要这个文件：可视化前端是一个纯静态页面，它不可能直接调用
你的 Python 代码。所以流程是：

    你写 Python  →  run.py 把每一代的种群和统计量存成一个 JSON
                 →  前端把这份 JSON 回放出来（拖时间轴看迭代过程）

日志格式（format = "ga/lab-log"，version = 1）：

    {
      "format": "ga/lab-log",
      "version": 1,
      "created_at": "...",
      "runs": [
        {
          "id": "onemax-seed42",
          "label": "OneMax · seed 42",
          "problem": { id, name, kind, gene_length, target, target_label,
                       bounds, items, capacity, cities },
          "config":  { population_size, max_generations, ..., seed },
          "history": [ {generation, best, mean, worst, diversity}, ... ],
          "snapshots": [ {generation, population: [{fitness, genes}, ...]}, ... ],
          "final_best": { genes, fitness }
        }
      ]
    }

基因的编码方式按问题类型区分，为的是让文件别太大：

    binary       →  "0101101..."        （一个字符串，比数组小好几倍）
    real         →  [1.850547]          （浮点数组）
    permutation  →  [3, 17, 0, 25, ...] （整数数组）

所有非有限值（inf / -inf / NaN）都会被写成 null，
因为 JSON 标准里没有 Infinity，JS 的 JSON.parse 会直接报错。
"""
import datetime
import io
import json
import math
import os

FORMAT = "ga/lab-log"
VERSION = 1


# --------------------------------------------------------------------
# 编码
# --------------------------------------------------------------------

def encode_genes(kind, genes):
    if kind == "binary":
        return "".join("1" if g else "0" for g in genes)
    if kind == "real":
        return [round(float(g), 6) for g in genes]
    return [int(g) for g in genes]


def _clean(obj):
    """把 inf / -inf / NaN 换成 null，保证 JSON.parse 不会炸。"""
    if isinstance(obj, float):
        return obj if math.isfinite(obj) else None
    if isinstance(obj, dict):
        return dict((k, _clean(v)) for k, v in obj.items())
    if isinstance(obj, (list, tuple)):
        return [_clean(v) for v in obj]
    return obj


def _gear_list(items):
    """把装备清单写成前端好用的形状。

    支持两种写法：
        (名称, 重量, 体积, 价值分)   ← 现在用的
        (重量, 价值)                ← 早期版本，补齐缺的字段
    """
    if not items:
        return None
    out = []
    for it in items:
        it = list(it)
        if len(it) >= 4:
            out.append({"name": it[0], "weight": it[1], "volume": it[2], "value": it[3]})
        else:
            out.append({"name": "装备", "weight": it[0], "volume": 0, "value": it[1]})
    return out


def _city_list(cities):
    """把城市清单写成前端好用的形状。

    支持两种写法：
        (名称, 国家, 经度, 纬度)   ← 现在用的
        (名称, 经度, 纬度) / (x, y)
    """
    if not cities:
        return None
    out = []
    for c in cities:
        c = list(c)
        if len(c) >= 4:
            out.append({"name": c[0], "country": c[1], "lon": c[2], "lat": c[3]})
        elif len(c) == 3:
            out.append({"name": c[0], "country": "", "lon": c[1], "lat": c[2]})
        else:
            out.append({"name": "城市", "country": "", "lon": c[0], "lat": c[1]})
    return out


def problem_meta(problem):
    return _clean({
        "id": problem.id,
        "name": problem.name,
        "kind": problem.kind,
        "gene_length": problem.gene_length,
        "target": problem.target,
        "target_label": problem.target_label,
        "bounds": list(problem.bounds) if problem.bounds else None,
        "items": _gear_list(problem.items),
        "weight_limit": getattr(problem, "weight_limit", None),
        "volume_limit": getattr(problem, "volume_limit", None),
        "cities": _city_list(problem.cities),
    })


def config_meta(config):
    out = {}
    for k in sorted(config.keys()):
        if k == "problem":
            continue
        v = config[k]
        if isinstance(v, float):
            v = round(v, 9)
        out[k] = _clean(v)
    return out


# --------------------------------------------------------------------
# 快照抽样
# --------------------------------------------------------------------

def snapshot_generations(total_generations, max_snapshots):
    """挑出要保存快照的代数：均匀铺开，一定包含第 0 代和最后一代。"""
    total_generations = int(total_generations)
    if total_generations <= 0:
        return [0]
    if max_snapshots is None or max_snapshots <= 1:
        return [total_generations]
    step = max(1, total_generations // (max_snapshots - 1))
    gens = list(range(0, total_generations + 1, step))
    if gens[-1] != total_generations:
        gens.append(total_generations)
    return gens


def sample_population(population, limit):
    """种群太大时抽一部分：一半留给最优，一半均匀撒开（保住多样性画面）。"""
    n = len(population)
    if limit is None or limit <= 0 or n <= limit:
        return list(range(n))
    half = max(1, limit // 2)
    order = sorted(range(n), key=lambda i: -population[i]["fitness"])
    picked = set(order[:half])
    rest = [i for i in range(n) if i not in picked]
    need = limit - len(picked)
    if need > 0 and rest:
        step = len(rest) / float(need)
        for k in range(need):
            picked.add(rest[min(len(rest) - 1, int(k * step))])
    return sorted(picked)


def _round(v, digits):
    if isinstance(v, float) and math.isfinite(v):
        return round(v, digits)
    return v


def make_snapshot(problem, population, generation, population_limit=120):
    idx = sample_population(population, population_limit)
    best_pos = 0
    best_fit = float("-inf")
    for pos, i in enumerate(idx):
        if population[i]["fitness"] > best_fit:
            best_fit = population[i]["fitness"]
            best_pos = pos
    return _clean({
        "generation": generation,
        "best_index": best_pos,
        "population": [
            {
                # 适应度只留 5 位小数：日志文件能小一半，画面上完全看不出差别
                "fitness": _round(population[i]["fitness"], 5),
                "genes": encode_genes(problem.kind, population[i]["genes"]),
            }
            for i in idx
        ],
    })


# --------------------------------------------------------------------
# 组装与写出
# --------------------------------------------------------------------

def build_run(run_id, label, problem, config, history, snapshots, final_best,
              extra=None):
    run = {
        "id": run_id,
        "label": label,
        "problem": problem_meta(problem),
        "config": config_meta(config),
        "history": _clean(history),
        "snapshots": snapshots,
        "final_best": None if final_best is None else _clean({
            "genes": encode_genes(problem.kind, final_best["genes"]),
            "fitness": final_best["fitness"],
        }),
    }
    if extra:
        run.update(_clean(extra))
    return run


def write_log(path, runs, extra=None, also_js=True, pretty=False):
    """写 JSON；默认同时写一个 .js 双胞胎。

    为什么要 .js：直接双击打开 HTML 时（file:// 协议），浏览器的安全策略
    不允许页面 fetch 本地 JSON 文件。但 <script src="..."> 是允许的。
    所以同一个文件写两份，前端两种加载方式都能用。
    """
    payload = {
        "format": FORMAT,
        "version": VERSION,
        "generator": "ga/lab run.py",
        "created_at": datetime.datetime.now().replace(microsecond=0).isoformat(),
        "runs": runs,
    }
    if extra:
        payload.update(_clean(extra))
    payload = _clean(payload)

    directory = os.path.dirname(os.path.abspath(path))
    if directory and not os.path.isdir(directory):
        os.makedirs(directory)

    # 默认不缩进：一份 40 代快照的日志缩进之后能膨胀到十几兆，
    # 浏览器解析也慢。要人肉看的话加 --pretty，或者用编辑器格式化。
    text = json.dumps(payload, ensure_ascii=False,
                      indent=(1 if pretty else None), allow_nan=False)
    with io.open(path, "w", encoding="utf-8") as f:
        f.write(text)

    if not also_js:
        return path, None

    js_path = path[:-5] + ".js" if path.endswith(".json") else path + ".js"
    with io.open(js_path, "w", encoding="utf-8") as f:
        f.write("/* 由 run.py 自动生成，别手改。 */\n")
        f.write("window.GA_LAB_LOG = ")
        f.write(json.dumps(payload, ensure_ascii=False, separators=(",", ":"), allow_nan=False))
        f.write(";\n")

    return path, js_path
