/* ============================================================
   ga-core.js —— 遗传算法参考实现（引擎）
   ------------------------------------------------------------
   这是本章的「标准答案」。作业一里你要自己从零写一遍同样的东西，
   接口和这里完全一致，所以实验室可以加载你的实现来对比。

   一代是怎么过去的：

        ┌──────────────────────────────────────────────────┐
        │  评价（算每个个体的适应度）                          │
        │      ↓                                            │
        │  精英保留（最好的 e 个原样复制）                      │
        │      ↓                                            │
        │  选择（按适应度挑父母）  ← 只是筛选，不产生新信息        │
        │      ↓                                            │
        │  交叉（两个父代交换片段）← 产生新信息                  │
        │      ↓                                            │
        │  变异（随机小幅扰动）    ← 产生新信息                  │
        │      ↓                                            │
        │  新一代种群 ───────────────────┐                    │
        └──────────────────────────────┼────────────────────┘
                                       └──→ 回到评价
   ============================================================ */
(function (root, factory) {
  var mod = factory(
    (typeof module === 'object' && module.exports) ? require('./rng.js') : root.GARng
  );
  if (typeof module === 'object' && module.exports) module.exports = mod;
  else root.GA = mod;
})(typeof globalThis !== 'undefined' ? globalThis : this, function (GARng) {
  'use strict';

  var VERSION = '1.0.0';

  /* 所有参数的默认值。实际问题会用自己的 problem.defaults 覆盖一部分，
     因为「合适的变异率」严重依赖编码方式 —— 二进制 0.02、实数 0.3。 */
  var DEFAULTS = {
    populationSize: 60,
    maxGenerations: 200,
    crossoverRate: 0.9,
    mutationRate: 0.02,
    mutationStrength: 0.2,
    crossoverType: 'auto',
    selection: 'tournament',
    tournamentSize: 3,
    rankPressure: 1.8,
    elitism: 2,
    seed: 42,
    stagnationLimit: 0        // > 0 时，最优值连续这么多代不涨就停止
  };

  function clamp(v, lo, hi) { return v < lo ? lo : (v > hi ? hi : v); }

  function mergeConfig(userConfig) {
    var cfg = {}, k;
    for (k in DEFAULTS) cfg[k] = DEFAULTS[k];
    var problem = userConfig && userConfig.problem;
    if (problem && problem.defaults) for (k in problem.defaults) cfg[k] = problem.defaults[k];
    if (userConfig) for (k in userConfig) cfg[k] = userConfig[k];
    return cfg;
  }

  function byFitnessDesc(a, b) { return b.fitness - a.fitness; }

  /* 适应度统一成「越大越好」，非有限值一律视为最差。
     学生写错代码时（返回 NaN、返回 undefined），引擎不会崩，
     而是让它自然被淘汰 —— 便于他们调试。 */
  function toFitness(raw) {
    return (typeof raw === 'number' && isFinite(raw)) ? raw : -Infinity;
  }

  /* ---------------- 基本操作 ---------------- */

  /** 造一个随机个体 */
  function initIndividual(problem, rng) {
    var L = problem.geneLength, genes = new Array(L), i;
    for (i = 0; i < L; i++) genes[i] = problem.initGene(rng, i);
    /* 排列编码的初值是 0..L-1 的「顺序排列」，必须打乱才是随机的 */
    if (problem.kind === 'permutation') genes = rng.shuffle(genes);
    if (problem.repair) genes = problem.repair(genes);
    return { genes: genes, fitness: -Infinity };
  }

  /** 算适应度并写回个体 */
  function evaluate(problem, individual) {
    individual.fitness = toFitness(problem.fitness(individual.genes));
    return individual.fitness;
  }

  /* ---------------- 选择 ---------------- */

  /** 轮盘赌：概率正比于适应度。必须处理负数（先整体平移）和全零。 */
  function selectRoulette(population, rng) {
    var n = population.length, i, min = Infinity, total = 0;
    for (i = 0; i < n; i++) if (population[i].fitness < min) min = population[i].fitness;
    if (!isFinite(min)) min = 0;
    var shift = min < 0 ? -min : 0;
    var w = new Array(n);
    for (i = 0; i < n; i++) {
      w[i] = population[i].fitness + shift;
      if (!(w[i] > 0)) w[i] = 0;
      total += w[i];
    }
    if (total <= 0) return population[rng.int(n)];      // 全部一样或全为 0 → 均匀随机
    var r = rng.next() * total, acc = 0;
    for (i = 0; i < n; i++) { acc += w[i]; if (r < acc) return population[i]; }
    return population[n - 1];
  }

  /** 锦标赛：随机抽 k 个，最强的当父母。k 越大选择压力越大。 */
  function selectTournament(population, config, rng) {
    var n = population.length;
    var k = Math.max(2, Math.min(config.tournamentSize || 3, n));
    var best = population[rng.int(n)];
    for (var i = 1; i < k; i++) {
      var c = population[rng.int(n)];
      if (c.fitness > best.fitness) best = c;
    }
    return best;
  }

  /** 线性排名：先排名次，再按名次给概率。对适应度尺度完全不敏感。 */
  function selectRank(population, config, rng) {
    var n = population.length;
    if (n === 1) return population[0];
    var pressure = clamp(config.rankPressure || 1.8, 1, 2);
    var sorted = population.slice().sort(byFitnessDesc);
    var i, w = new Array(n), total = 0;
    for (i = 0; i < n; i++) {
      w[i] = pressure - (pressure - 1) * 2 * i / (n - 1);   // 第 0 名 pressure，最后一名 2-pressure
      if (w[i] < 0) w[i] = 0;
      total += w[i];
    }
    if (total <= 0) return sorted[rng.int(n)];
    var r = rng.next() * total, acc = 0;
    for (i = 0; i < n; i++) { acc += w[i]; if (r < acc) return sorted[i]; }
    return sorted[n - 1];
  }

  function select(population, config, rng) {
    var mode = config.selection || 'tournament';
    if (mode === 'roulette') return selectRoulette(population, rng);
    if (mode === 'rank') return selectRank(population, config, rng);
    return selectTournament(population, config, rng);
  }

  /* ---------------- 交叉 ---------------- */

  /** 'auto' 会按编码类型挑一个合适的：二进制→单点，实数→算术，排列→OX */
  function resolveCrossoverType(problem, config) {
    var t = config.crossoverType || 'auto';
    if (t !== 'auto') return t;
    if (problem.kind === 'permutation') return 'ox';
    if (problem.kind === 'real') return 'arithmetic';
    return 'single';
  }

  /** 顺序交叉（OX）：排列编码专用。结果一定是合法排列。 */
  function orderCrossover(parentA, parentB, rng) {
    var L = parentA.length;
    if (L < 2) return parentA.slice();
    var i = rng.int(L), j = rng.int(L);
    var lo = Math.min(i, j), hi = Math.max(i, j);
    var child = new Array(L), used = {}, k;
    for (k = lo; k <= hi; k++) { child[k] = parentA[k]; used[parentA[k]] = 1; }
    var idx = (hi + 1) % L;
    for (k = 0; k < L; k++) {
      var gene = parentB[(hi + 1 + k) % L];
      if (!used[gene]) { child[idx] = gene; used[gene] = 1; idx = (idx + 1) % L; }
    }
    return child;
  }

  /** 交叉。返回子代基因数组（1 或 2 个）。 */
  function crossover(parentA, parentB, problem, config, rng) {
    var a = parentA.genes, b = parentB.genes, L = a.length, i;
    if (!rng.chance(config.crossoverRate) || L < 2) return [a.slice(), b.slice()];

    var type = resolveCrossoverType(problem, config);

    if (type === 'ox') return [orderCrossover(a, b, rng), orderCrossover(b, a, rng)];

    if (type === 'arithmetic') {
      var bounds = problem.bounds || [0, 1];
      var c1 = new Array(L), c2 = new Array(L);
      for (i = 0; i < L; i++) {
        var alpha = rng.range(-0.25, 1.25);          // BLX-0.25：允许轻微越界，扩大探索范围
        c1[i] = clamp(a[i] + alpha * (b[i] - a[i]), bounds[0], bounds[1]);
        c2[i] = clamp(b[i] + alpha * (a[i] - b[i]), bounds[0], bounds[1]);
      }
      return [c1, c2];
    }

    if (type === 'uniform') {
      var u1 = new Array(L), u2 = new Array(L);
      for (i = 0; i < L; i++) {
        if (rng.next() < 0.5) { u1[i] = a[i]; u2[i] = b[i]; }
        else { u1[i] = b[i]; u2[i] = a[i]; }
      }
      return [u1, u2];
    }

    if (type === 'two') {
      var p1 = 1 + rng.int(L - 1), p2 = 1 + rng.int(L - 1);
      while (p2 === p1) p2 = 1 + rng.int(L - 1);
      var lo = Math.min(p1, p2), hi = Math.max(p1, p2);
      return [
        a.slice(0, lo).concat(b.slice(lo, hi), a.slice(hi)),
        b.slice(0, lo).concat(a.slice(lo, hi), b.slice(hi))
      ];
    }

    /* 默认：单点交叉 */
    var cut = 1 + rng.int(L - 1);
    return [
      a.slice(0, cut).concat(b.slice(cut)),
      b.slice(0, cut).concat(a.slice(cut))
    ];
  }

  /* ---------------- 变异 ---------------- */

  /**
   * 变异：每个基因以 mutationRate 的概率被扰动。返回新数组。
   *
   * 三种编码的「扰动」不是同一个动作：
   *   二进制  → 把这个位翻转（0↔1）
   *   实数    → 加上一个高斯噪声，强度由 mutationStrength 决定
   *   排列    → 反转一段随机区间（inversion）
   *
   * 为什么排列编码用「反转一段」而不是「交换两个位置」：
   * 在 TSP 里，交换两个城市会破坏 4 条边，几乎总是把一条好路径改坏；
   * 而反转一段区间（等价于 2-opt 的一步）只改变 2 条边，
   * 是真正能把路径越改越短的动作。实测（种群 100 / 500 代 / pm 0.02 /
   * 精英 2 / 锦标赛 k=3，5 个种子取平均）：反转变异 433，交换变异 470。
   */
  function mutate(genes, problem, config, rng) {
    var g = genes.slice(), L = g.length, i;
    var pm = config.mutationRate;

    if (problem.kind === 'permutation') {
      for (i = 0; i < L; i++) {
        if (!rng.chance(pm)) continue;
        var j = rng.int(L);
        if (j === i) continue;
        var lo = Math.min(i, j), hi = Math.max(i, j);
        while (lo < hi) { var t = g[lo]; g[lo] = g[hi]; g[hi] = t; lo++; hi--; }
      }
    } else if (problem.kind === 'real') {
      var b = problem.bounds || [0, 1];
      var sigma = (config.mutationStrength || 0.2) * (b[1] - b[0]);
      for (i = 0; i < L; i++) {
        if (rng.chance(pm)) g[i] = clamp(g[i] + rng.gauss() * sigma, b[0], b[1]);
      }
    } else {
      for (i = 0; i < L; i++) if (rng.chance(pm)) g[i] = g[i] ? 0 : 1;
    }

    if (problem.repair) g = problem.repair(g);
    return g;
  }

  /* ---------------- 一代 ---------------- */

  /** 推进一代：评价 → 精英保留 → 选择 / 交叉 / 变异 填满剩下的位置 */
  function evolveOnce(problem, population, config, rng) {
    var N = config.populationSize;
    var kids = [], e, c;
    var sorted = population.slice().sort(byFitnessDesc);

    /* 精英保留：最好的 e 个原样进下一代，不参与交叉变异。
       没有它，最优个体随时可能被交叉/变异毁掉，最优曲线会呈锯齿状。 */
    var elite = Math.max(0, Math.min(config.elitism | 0, sorted.length, N));
    for (e = 0; e < elite; e++) {
      kids.push({ genes: sorted[e].genes.slice(), fitness: sorted[e].fitness });
    }

    while (kids.length < N) {
      var pa = select(population, config, rng);
      var pb = select(population, config, rng);
      var children = crossover(pa, pb, problem, config, rng);
      for (c = 0; c < children.length && kids.length < N; c++) {
        var ind = { genes: mutate(children[c], problem, config, rng), fitness: -Infinity };
        evaluate(problem, ind);
        kids.push(ind);
      }
    }
    return kids.slice(0, N);
  }

  /* ---------------- 多样性 ---------------- */

  /**
   * 种群多样性 ∈ [0, 1]。1 = 完全分散，0 = 所有个体一模一样。
   * 这是判断「早熟收敛」最直接的指标：它掉到 0 附近之后，
   * 最优曲线基本不可能再涨 —— 因为再没有新基因组合可试了。
   *
   * 三种编码各用各的度量：
   *   二进制  → 每一位的二元熵（以 2 为底）平均
   *   实数    → 每一位标准差的平均（除以均匀分布的标准差做归一化）
   *   排列    → 每一位上城市编号的熵（除以 log L 归一化）平均
   */
  function diversity(problem, population) {
    var n = population.length;
    if (n < 2 || !population[0]) return 0;
    var L = population[0].genes.length, i, k;
    if (L === 0) return 0;
    var total = 0;

    if (problem.kind === 'real') {
      var b = problem.bounds || [0, 1];
      var maxStd = (b[1] - b[0]) / Math.sqrt(12);
      for (k = 0; k < L; k++) {
        var mean = 0;
        for (i = 0; i < n; i++) mean += population[i].genes[k];
        mean /= n;
        var v = 0;
        for (i = 0; i < n; i++) { var d = population[i].genes[k] - mean; v += d * d; }
        v /= n;
        total += maxStd > 0 ? Math.min(1, Math.sqrt(v) / maxStd) : 0;
      }
      return total / L;
    }

    if (problem.kind === 'permutation') {
      var logL = Math.log(L);
      if (logL <= 0) return 0;
      for (k = 0; k < L; k++) {
        var cnt = {}, h = 0, key;
        for (i = 0; i < n; i++) { var g = population[i].genes[k]; cnt[g] = (cnt[g] || 0) + 1; }
        for (key in cnt) { var p = cnt[key] / n; h -= p * Math.log(p); }
        total += h / logL;
      }
      return total / L;
    }

    for (k = 0; k < L; k++) {
      var ones = 0;
      for (i = 0; i < n; i++) if (population[i].genes[k]) ones++;
      var q = ones / n;
      total += (q <= 0 || q >= 1) ? 0 : (-q * Math.log(q) - (1 - q) * Math.log(1 - q)) / Math.LN2;
    }
    return total / L;
  }

  /* ---------------- 统计 ---------------- */

  function computeStats(problem, population, generation) {
    var n = population.length, i;
    var best = -Infinity, worst = -Infinity, sum = 0, count = 0, bestInd = population[0] || null;
    for (i = 0; i < n; i++) {
      var f = population[i].fitness;
      if (f > best) { best = f; bestInd = population[i]; }
      if (f > worst || i === 0) worst = f;
      if (isFinite(f)) { sum += f; count++; }
    }
    if (bestInd && bestInd.fitness !== best) {           // 全为 -Infinity 时的兜底
      for (i = 0; i < n; i++) if (population[i].fitness === best) { bestInd = population[i]; break; }
    }
    return {
      generation: generation,
      best: best,
      mean: count ? sum / count : 0,
      worst: worst,
      diversity: diversity(problem, population),
      bestIndividual: bestInd
    };
  }

  /* ---------------- 引擎 ---------------- */

  /**
   * 创建一次实验。
   * @param {object} userConfig 至少要给 problem，其余见 DEFAULTS
   */
  function createEngine(userConfig) {
    var config = mergeConfig(userConfig);
    var problem = config.problem;
    if (!problem) throw new Error('GA.createEngine 需要一个 problem');

    var rng = null, population = [], generation = 0, evaluations = 0;
    var converged = false, stagnation = 0, lastBest = -Infinity, history = [];

    function record(stats) {
      history.push({
        generation: stats.generation,
        best: stats.best,
        mean: stats.mean,
        worst: stats.worst,
        diversity: stats.diversity
      });
    }

    function reset() {
      rng = GARng.createRNG(config.seed);
      population = [];
      for (var i = 0; i < config.populationSize; i++) {
        var ind = initIndividual(problem, rng);
        evaluate(problem, ind);
        population.push(ind);
      }
      generation = 0;
      evaluations = config.populationSize;
      converged = false;
      stagnation = 0;
      lastBest = -Infinity;
      history = [];
      var s = computeStats(problem, population, generation);
      record(s);
      return s;
    }

    function step() {
      if (converged) return computeStats(problem, population, generation);
      population = evolveOnce(problem, population, config, rng);
      generation++;
      evaluations += population.length;
      var s = computeStats(problem, population, generation);
      if (s.best > lastBest + 1e-12) { lastBest = s.best; stagnation = 0; }
      else { stagnation++; }
      if (config.stagnationLimit > 0 && stagnation >= config.stagnationLimit) converged = true;
      record(s);
      return s;
    }

    function runTo(targetGeneration) {
      var guard = 0;
      while (generation < targetGeneration && !converged && guard++ < 100000) step();
      return computeStats(problem, population, generation);
    }

    var engine = {
      config: function () { return config; },
      problem: problem,
      get generation() { return generation; },
      get population() { return population; },
      get history() { return history; },
      get evaluations() { return evaluations; },
      get converged() { return converged; },
      reset: reset,
      step: step,
      runTo: runTo,
      stats: function () { return computeStats(problem, population, generation); },
      best: function () {
        var s = computeStats(problem, population, generation);
        return s.bestIndividual
          ? { genes: s.bestIndividual.genes.slice(), fitness: s.bestIndividual.fitness }
          : null;
      },
      /** 一次跑完（供测试和批量实验用） */
      run: function (maxGen) {
        reset();
        runTo(maxGen === undefined ? config.maxGenerations : maxGen);
        return computeStats(problem, population, generation);
      }
    };

    reset();
    return engine;
  }

  return {
    version: VERSION,
    DEFAULTS: DEFAULTS,
    createEngine: createEngine,
    /* 下面这些单独导出，方便测试逐个验证，也方便你对照作业里的函数 */
    initIndividual: initIndividual,
    evaluate: evaluate,
    select: select,
    tournament: selectTournament,
    roulette: selectRoulette,
    rank: selectRank,
    crossover: crossover,
    orderCrossover: orderCrossover,
    mutate: mutate,
    evolveOnce: evolveOnce,
    diversity: diversity,
    computeStats: computeStats,
    mergeConfig: mergeConfig
  };
});
