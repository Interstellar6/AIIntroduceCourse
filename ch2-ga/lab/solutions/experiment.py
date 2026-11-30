"""作业三 · 参考答案（参数对照实验）

交作业之前请不要看这个文件。
"""
from solutions import ga_core as _ga_core


def _default_create_engine(config):
    return _ga_core.create_engine(config)


# ---------------- TODO 1 ----------------

def sweep(options):
    param = options["param"]
    values = list(options["values"])
    runs = int(options.get("runs", 3))
    base_config = options.get("base_config") or {}
    problem = options["problem"]
    max_generations = int(options.get("max_generations", 200))
    target = options.get("target_fitness")
    seed_base = int(options.get("seed_base", 1000))
    create_engine = options.get("create_engine") or _default_create_engine

    rows = []
    for value in values:
        sum_best = 0.0
        sum_mean = 0.0
        sum_worst = 0.0
        sum_div = 0.0
        hits = []
        reached = 0

        for r in range(runs):
            cfg = dict(base_config)
            cfg[param] = value
            cfg["problem"] = problem
            cfg["seed"] = seed_base + r
            cfg["max_generations"] = max_generations

            engine = create_engine(cfg)
            engine.reset()

            hit = None
            while engine.generation < max_generations:
                engine.step()
                if (hit is None and target is not None
                        and engine.stats()["best"] >= target):
                    hit = engine.generation

            s = engine.stats()
            sum_best += s["best"]
            sum_mean += s["mean"]
            sum_worst += s["worst"]
            sum_div += s["diversity"]
            if hit is not None:
                hits.append(hit)
                reached += 1

        rows.append({
            "value": value,
            "runs": runs,
            "best": sum_best / runs,
            "mean": sum_mean / runs,
            "worst": sum_worst / runs,
            "diversity": sum_div / runs,
            "generations_to_target": (sum(hits) / len(hits)) if hits else None,
            "reached": reached,
        })
    return rows


# ---------------- TODO 2 ----------------

def summarize(rows):
    lines = [
        "| 参数值 | 运行次数 | 最优适应度 | 平均适应度 | 最差适应度 | 末代多样性 | 收敛代数 |",
        "| --- | --- | --- | --- | --- | --- | --- |",
    ]
    for row in rows:
        g = row.get("generations_to_target")
        gtxt = "—" if g is None else "%.1f" % g
        lines.append("| %s | %d | %.3f | %.3f | %.3f | %.3f | %s |" % (
            _fmt_value(row.get("value")),
            int(row.get("runs", 0)),
            float(row.get("best", 0.0)),
            float(row.get("mean", 0.0)),
            float(row.get("worst", 0.0)),
            float(row.get("diversity", 0.0)),
            gtxt,
        ))
    return "\n".join(lines)


def _fmt_value(v):
    if isinstance(v, float):
        return ("%.4f" % v).rstrip("0").rstrip(".")
    return str(v)


def sweep_and_summarize(options):
    return summarize(sweep(options))
