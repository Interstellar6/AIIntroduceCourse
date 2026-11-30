#!/usr/bin/env python3
"""遗传算法实验台 —— 命令行入口。

在 ga/lab/ 目录下运行：

    uv run python run.py --list
        看看有哪些问题、它们的默认参数。

    uv run python run.py
        用 OneMax 跑一次（默认 seed 42），把结果导出成可视化日志。

    uv run python run.py --problem tsp --pop 100 --gens 500 --pm 0.02 --seed 7
        换问题、换参数。

    uv run python run.py --sweep mutation_rate --values 0,0.01,0.05,0.2 --runs 3
        扫一个参数的一组取值（每个取值重复 3 次，用 3 个不同的随机种子），
        同时把「参数 → 效果」的曲线和一张 markdown 表格一起导出。

    uv run python run.py --demo
        一次性生成演示数据（四个问题 + 一组变异率对照），供前端「加载演示数据」用。

导出之后，用浏览器打开可视化前端：

    playground/index.html  →  切到「回放我的实验」→ 选择 results/last-run.json

（如果你的 Python 代码还没写完，会看到清清楚楚的 TODO 报错，
  而不是一堆看不懂的堆栈 —— 先去做作业。）
"""
import argparse
import os
import re
import sys
import time

HERE = os.path.dirname(os.path.abspath(__file__))
if HERE not in sys.path:
    sys.path.insert(0, HERE)

import logio                                                     # noqa: E402
from homework.problem_base import OneMax, FuncExtremum           # noqa: E402


# --------------------------------------------------------------------
# 参数名规范化：界面上习惯写 mutationRate，Python 里是 mutation_rate
# --------------------------------------------------------------------

def snake(name):
    return re.sub(r"(?<!^)(?=[A-Z])", "_", name).lower()


PROBLEMS = ["onemax", "func", "knapsack", "tsp"]

# 只接受整数的配置项
INT_KEYS = ("population_size", "max_generations", "elitism", "tournament_size", "seed")

PARAM_HELP = {
    "population_size": "种群规模",
    "max_generations": "最大代数",
    "crossover_rate": "交叉率",
    "mutation_rate": "变异率",
    "mutation_strength": "变异强度（实数编码）",
    "elitism": "精英保留个数",
    "selection": "选择策略",
    "tournament_size": "锦标赛规模 k",
    "rank_pressure": "排名选择压力",
    "crossover_type": "交叉方式",
    "seed": "随机种子",
    "stagnation_limit": "停滞多少代后停止",
}


def build_problem(name, ga_core, problems_module):
    if name == "onemax":
        return OneMax(100)
    if name == "func":
        return FuncExtremum()
    if name == "knapsack":
        return problems_module.knapsack()
    if name == "tsp":
        return problems_module.tsp()
    raise SystemExit("认不出的问题：%s（可选：%s）" % (name, "、".join(PROBLEMS)))


# 加 --solution 时，改从 solutions/ 里加载（用来生成演示数据、复核参考结果）
USE_SOLUTION = False


def load_modules():
    """延迟导入：学生代码里的语法错误在这里才会炸出来，报错更清楚。"""
    import importlib
    if USE_SOLUTION:
        return (importlib.import_module("solutions.ga_core"),
                importlib.import_module("solutions.problems"),
                importlib.import_module("solutions.experiment"))
    return (importlib.import_module("homework.hw1_ga_core.ga_core"),
            importlib.import_module("homework.hw2_problem.problems"),
            importlib.import_module("homework.hw3_analysis.experiment"))


# --------------------------------------------------------------------
# 跑一次并采快照
# --------------------------------------------------------------------

def run_one(ga_core, problem, config, snapshots, snapshot_pop, take_snapshots=True):
    engine = ga_core.create_engine(config)
    engine.reset()

    max_generations = int(config["max_generations"])
    want = set(logio.snapshot_generations(max_generations, snapshots)) \
        if take_snapshots else set()
    snaps = []

    if 0 in want:
        snaps.append(logio.make_snapshot(problem, engine.population, 0, snapshot_pop))

    started = time.time()
    while engine.generation < max_generations:
        engine.step()
        if engine.generation in want:
            snaps.append(logio.make_snapshot(
                problem, engine.population, engine.generation, snapshot_pop))
    elapsed_ms = int((time.time() - started) * 1000)

    # 同一代不要重复存
    seen = set()
    unique = []
    for s in snaps:
        if s["generation"] in seen:
            continue
        seen.add(s["generation"])
        unique.append(s)

    return engine, unique, elapsed_ms


def format_config(config):
    c = dict(config)
    c.pop("problem", None)
    sel = c.get("selection", "?")
    if sel == "tournament":
        sel = "tournament(k=%s)" % c.get("tournament_size", "?")
    return (
        "种群规模 %s ｜ 最大代数 %s ｜ 交叉率 %s ｜ 变异率 %s\n"
        "  选择策略 %s ｜ 精英保留 %s ｜ 交叉方式 %s ｜ 随机种子 %s"
        % (c.get("population_size"), c.get("max_generations"),
           c.get("crossover_rate"), c.get("mutation_rate"),
           sel, c.get("elitism"), c.get("crossover_type"), c.get("seed"))
    )


def print_run_report(problem, engine, elapsed_ms, note=""):
    h = engine.history
    print("  问题      %s（%s 编码，%d 个基因）%s"
          % (problem.name, problem.kind, problem.gene_length, note))
    print("  " + format_config(engine.config))
    print("  " + "─" * 62)
    picks = [0]
    if len(h) > 2:
        picks.append(len(h) // 2)
    picks.append(len(h) - 1)
    for i in picks:
        row = h[i]
        print("  第 %4d 代  最优 %-12s 平均 %-12s 多样性 %.3f"
              % (row["generation"],
                 _num(row["best"]), _num(row["mean"]), row["diversity"]))
    print("  " + "─" * 62)
    if problem.target is not None:
        best = h[-1]["best"]
        gap = problem.target - best
        print("  距离目标（%s）：%s" % (problem.target_label, _num(gap)))
    print("  用时 %d ms ｜ 适应度评价 %d 次 ｜ 最优个体：%s"
          % (elapsed_ms, engine.evaluations, problem.describe(engine.best()["genes"])))


def _num(v):
    if v is None:
        return "—"
    if isinstance(v, float):
        if v != v:
            return "NaN"
        if v in (float("inf"), float("-inf")):
            return "∞" if v > 0 else "-∞"
        a = abs(v)
        if a >= 10000:
            return "%.3e" % v
        if a >= 100:
            return "%.2f" % v
        if a >= 1:
            return "%.4f" % v
        return "%.6f" % v
    return str(v)


# --------------------------------------------------------------------
# 子命令
# --------------------------------------------------------------------

def cmd_list():
    print("可用的问题：")
    ga_core, problems_module, _ = load_modules()
    for name in PROBLEMS:
        problem = build_problem(name, ga_core, problems_module)
        print("")
        print("  %-9s %s" % (name, problem.name))
        print("            编码 %s，基因 %d 个" % (problem.kind, problem.gene_length))
        if problem.target_label:
            print("            目标 %s" % problem.target_label)
        ga_core_ref = ga_core
        shown = ga_core_ref.merge_config({"problem": problem, "seed": 42})
        shown["crossover_type"] = shown.get("crossover_type") or "auto"
        print("            默认参数（问题的 defaults + 引擎默认值）")
        for line in format_config(shown).split("\n"):
            print("            " + line.strip())
    print("")
    print("可调参数（--set key=value 可以改任意一个）：")
    for key in sorted(PARAM_HELP):
        print("  %-20s %s" % (key, PARAM_HELP[key]))
    print("")
    print("例：uv run python run.py --problem tsp --set mutation_rate=0.05 --set elitism=5")


def parse_values(raw, key):
    parts = [p.strip() for p in raw.split(",") if p.strip()]
    if key in INT_KEYS:
        return [int(float(p)) for p in parts]
    if key == "selection":
        return parts
    if key == "crossover_type":
        return parts
    return [float(p) for p in parts]


def apply_overrides(config, args):
    for item in (args.set or []):
        if "=" not in item:
            raise SystemExit("--set 要写成 key=value，比如 --set mutation_rate=0.05")
        k, v = item.split("=", 1)
        k = snake(k.strip())
        config[k] = _coerce(k, v.strip())
    direct = {
        "pop": "population_size", "gens": "max_generations",
        "pc": "crossover_rate", "pm": "mutation_rate",
        "strength": "mutation_strength", "elite": "elitism",
        "selection": "selection", "tournament": "tournament_size",
        "crossover": "crossover_type", "seed": "seed",
    }
    for attr, key in direct.items():
        val = getattr(args, attr)
        if val is not None:
            config[key] = _coerce(key, val)
    return config


def _coerce(key, value):
    if key in INT_KEYS:
        return int(float(value))
    if key in ("selection", "crossover_type"):
        return str(value)
    try:
        return float(value)
    except (TypeError, ValueError):
        return str(value)


def cmd_single(args):
    ga_core, problems_module, _ = load_modules()
    problem = build_problem(args.problem, ga_core, problems_module)
    config = dict(problem.defaults)
    config["problem"] = problem
    config.setdefault("seed", 42)
    config = apply_overrides(config, args)

    print("=" * 68)
    print("跑一次遗传算法")
    print("=" * 68)
    try:
        engine, snaps, elapsed_ms = run_one(
            ga_core, problem, config, args.snapshots, args.snapshot_pop)
    except NotImplementedError as e:
        return _todo_error(e)
    except Exception as e:                                     # noqa: BLE001
        return _runtime_error(e)

    print_run_report(problem, engine, elapsed_ms, note="  ← 你现在跑的就是它")
    print("")

    label = args.label or "%s · seed %s" % (problem.name, config.get("seed"))
    run = logio.build_run(
        run_id="%s-seed%s" % (problem.id, config.get("seed")),
        label=label,
        problem=problem,
        config=engine.config,
        history=engine.history,
        snapshots=snaps,
        final_best=engine.best(),
        extra={"elapsed_ms": elapsed_ms},
    )
    path, js_path = logio.write_log(args.export, [run], also_js=not args.no_js,
                                    pretty=args.pretty)
    print("已导出：%s" % path)
    if js_path:
        print("        %s（离线双击打开 HTML 时用这个）" % js_path)
    print("")
    print("下一步：用浏览器打开 playground/index.html → 切到「回放我的实验」→ 选这个文件。")
    print("        直达链接（会自动切到这个问题）：playground/index.html?problem=%s"
          % problem.id)
    return 0


def cmd_sweep(args):
    ga_core, problems_module, experiment = load_modules()
    param = snake(args.sweep)
    values = parse_values(args.values, param)
    problem = build_problem(args.problem, ga_core, problems_module)

    base = dict(problem.defaults)
    base.pop(param, None)
    config = dict(base)
    config["problem"] = problem
    config = apply_overrides(config, args)
    # --seed 没给就用 42（apply_overrides 只会覆盖显式传进来的参数）
    config.setdefault("seed", 42)
    max_generations = int(config.get("max_generations"))
    seed_base = int(config.get("seed"))

    print("=" * 68)
    print("参数对照实验：%s" % (PARAM_HELP.get(param, param)))
    print("=" * 68)
    print("  问题 %s ｜ 取值 %s ｜ 每组重复 %d 次 ｜ 每组 %d 代"
          % (problem.name, values, args.runs, max_generations))
    print("")

    options = {
        "param": param,
        "values": values,
        "runs": args.runs,
        "base_config": base,
        "problem": problem,
        "max_generations": max_generations,
        "target_fitness": problem.target,
        "seed_base": seed_base,
        "create_engine": ga_core.create_engine,
    }
    try:
        rows = experiment.sweep(options)
        table = experiment.summarize(rows)
    except NotImplementedError as e:
        return _todo_error(e)
    except Exception as e:                                     # noqa: BLE001
        return _runtime_error(e)

    print(table)
    print("")

    # 再为每个取值跑一次「代表运行」，好在前端把曲线叠起来看
    runs = []
    for index, value in enumerate(values):
        cfg = dict(base)
        cfg[param] = value
        cfg["problem"] = problem
        cfg["seed"] = seed_base
        cfg["max_generations"] = max_generations
        # 默认只有第一个取值存逐代快照：对照实验主要看曲线，
        # 每个取值都存快照会让日志文件大上好几倍。
        take = args.snapshot_all or index == 0
        try:
            engine, snaps, elapsed_ms = run_one(
                ga_core, problem, cfg, args.snapshots, args.snapshot_pop, take)
        except Exception as e:                                 # noqa: BLE001
            return _runtime_error(e)
        runs.append(logio.build_run(
            run_id="%s-%s-%s" % (problem.id, param, value),
            label="%s = %s" % (param, value),
            problem=problem,
            config=engine.config,
            history=engine.history,
            snapshots=snaps,
            final_best=engine.best(),
            extra={"elapsed_ms": elapsed_ms},
        ))

    payload_extra = {
        "sweep": {
            "param": param,
            "param_label": PARAM_HELP.get(param, param),
            "values": values,
            "runs_per_value": args.runs,
            "rows": rows,
            "markdown": table,
        }
    }
    path, js_path = logio.write_log(args.export, runs, extra=payload_extra,
                                    also_js=not args.no_js, pretty=args.pretty)
    print("已导出：%s（%d 条曲线）" % (path, len(runs)))
    if js_path:
        print("        %s" % js_path)
    return 0


def cmd_demo(args):
    """生成前端「加载演示数据」用的那一份。"""
    ga_core, problems_module, experiment = load_modules()
    runs = []
    print("正在生成演示数据……")

    for name, seed in (("onemax", 42), ("func", 7), ("knapsack", 3), ("tsp", 1)):
        problem = build_problem(name, ga_core, problems_module)
        config = dict(problem.defaults)
        config["problem"] = problem
        config["seed"] = seed
        engine, snaps, elapsed_ms = run_one(
            ga_core, problem, config, args.snapshots, args.snapshot_pop)
        print("  %-9s 最优 %s" % (name, _num(engine.stats()["best"])))
        runs.append(logio.build_run(
            run_id="%s-seed%s" % (problem.id, seed),
            label="%s · seed %s" % (problem.name, seed),
            problem=problem, config=engine.config, history=engine.history,
            snapshots=snaps, final_best=engine.best(),
            extra={"elapsed_ms": elapsed_ms},
        ))

    # 一组变异率对照
    problem = build_problem("onemax", ga_core, problems_module)
    values = [0.0, 0.005, 0.01, 0.03]
    base = dict(problem.defaults)
    base.pop("mutation_rate", None)
    base["max_generations"] = 120
    for i, v in enumerate(values):
        cfg = dict(base)
        cfg["mutation_rate"] = v
        cfg["problem"] = problem
        cfg["seed"] = 42
        engine, snaps, elapsed_ms = run_one(
            ga_core, problem, cfg, args.snapshots, args.snapshot_pop,
            take_snapshots=(i == 0))
        print("  mutation_rate=%-6s 最优 %s" % (v, _num(engine.stats()["best"])))
        runs.append(logio.build_run(
            run_id="onemax-pm-%s" % v,
            label="mutation_rate = %s" % v,
            problem=problem, config=engine.config, history=engine.history,
            snapshots=snaps, final_best=engine.best(),
            extra={"elapsed_ms": elapsed_ms},
        ))

    out = os.path.join(HERE, "results", "demo-log.json")
    path, js_path = logio.write_log(out, runs, also_js=True, extra={
        "demo": True,
        "note": "前端「加载演示数据」按钮读的就是这份文件（demo-log.js）。",
    })
    print("")
    print("已导出 %d 条演示曲线：%s" % (len(runs), path))
    print("                        %s" % js_path)
    return 0


# --------------------------------------------------------------------
# 报错文案
# --------------------------------------------------------------------

def _todo_error(err):
    print("")
    print("✗ 你的作业还没写完：" + str(err))
    print("")
    print("  TODO 在 homework/ 下面这三个文件里：")
    print("    homework/hw1_ga_core/ga_core.py     6 个 TODO（遗传算法核心）")
    print("    homework/hw2_problem/problems.py    3 个 TODO（背包 / TSP / OX）")
    print("    homework/hw3_analysis/experiment.py 2 个 TODO（参数对照实验）")
    print("")
    print("  想看参考实现长什么样：solutions/ 目录。但请先自己想。")
    return 1


def _runtime_error(err):
    import traceback
    print("")
    print("✗ 运行出错了：%s: %s" % (type(err).__name__, err))
    print("")
    traceback.print_exc()
    print("")
    print("  提示：先把 `uv run python homework/tests/run.py` 跑通，再来跑实验。")
    return 1


# --------------------------------------------------------------------
# 命令行
# --------------------------------------------------------------------

def build_parser():
    p = argparse.ArgumentParser(
        prog="run.py",
        description="遗传算法实验台：跑一次实验，导出成前端能回放的日志。",
        formatter_class=argparse.RawDescriptionHelpFormatter,
        epilog="例：\n"
               "  uv run python run.py --list\n"
               "  uv run python run.py --problem func --seed 7\n"
               "  uv run python run.py --sweep mutation_rate --values 0,0.01,0.05,0.2 --runs 3\n"
               "  uv run python run.py --demo\n",
    )
    p.add_argument("--list", action="store_true", help="列出所有问题和可调参数")
    p.add_argument("--problem", default="onemax",
                   help="问题：%s（默认 onemax）" % "、".join(PROBLEMS))
    p.add_argument("--seed", type=int, default=None, help="随机种子（默认取问题默认值或 42）")
    p.add_argument("--pop", type=int, default=None, help="种群规模")
    p.add_argument("--gens", type=int, default=None, help="最大代数")
    p.add_argument("--pc", type=float, default=None, help="交叉率")
    p.add_argument("--pm", type=float, default=None, help="变异率")
    p.add_argument("--strength", type=float, default=None, help="变异强度（实数编码）")
    p.add_argument("--elite", type=int, default=None, help="精英保留个数")
    p.add_argument("--selection", default=None,
                   help="选择策略：roulette / tournament / rank")
    p.add_argument("--tournament", type=int, default=None, help="锦标赛规模 k")
    p.add_argument("--crossover", default=None,
                   help="交叉方式：auto / single / two / uniform / arithmetic / ox")
    p.add_argument("--set", action="append", metavar="KEY=VALUE",
                   help="直接改任意配置项，可以重复写")
    p.add_argument("--snapshots", type=int, default=30,
                   help="保存多少代快照（默认 30，包含第 0 代和最后一代）")
    p.add_argument("--snapshot-pop", type=int, default=60,
                   help="每次快照最多保存多少个个体（默认 60）")
    p.add_argument("--pretty", action="store_true",
                   help="JSON 带缩进（默认紧凑，文件小很多）")
    p.add_argument("--label", default=None, help="给这次运行起个名字")
    p.add_argument("--export", default=os.path.join(HERE, "results", "last-run.json"),
                   help="导出路径（默认 results/last-run.json）")
    p.add_argument("--no-js", action="store_true", help="只写 JSON，不写 .js 双胞胎")
    p.add_argument("--sweep", default=None, metavar="PARAM",
                   help="扫一个参数，比如 --sweep mutation_rate")
    p.add_argument("--values", default="0,0.01,0.05,0.2",
                   help="配合 --sweep：取值列表，逗号分隔")
    p.add_argument("--runs", type=int, default=3,
                   help="配合 --sweep：每个取值重复跑几次（默认 3）")
    p.add_argument("--demo", action="store_true",
                   help="生成前端「加载演示数据」用的 results/demo-log.json")
    p.add_argument("--snapshot-all", action="store_true",
                   help="配合 --sweep：让每个取值都存快照（默认只有第一个存，文件小很多）")
    p.add_argument("--solution", action="store_true",
                   help="忽略作业目录，直接用 solutions/ 里的参考实现")
    return p


def main(argv=None):
    global USE_SOLUTION
    args = build_parser().parse_args(argv)
    USE_SOLUTION = bool(args.solution)
    if args.list:
        cmd_list()
        return 0
    if args.demo:
        try:
            return cmd_demo(args)
        except NotImplementedError as e:
            return _todo_error(e)
    if args.sweep:
        return cmd_sweep(args)
    return cmd_single(args)


if __name__ == "__main__":
    sys.exit(main())
