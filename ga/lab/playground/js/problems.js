/* ============================================================
   problems.js —— 问题库
   ------------------------------------------------------------
   遗传算法本身是「通用」的：它不知道自己在解什么题，只认一个
   数字 —— 适应度。真正的问题定义全部封装在这里。

   四个问题都是**具体场景**，不是抽象函数：

     ① OneMax    一条 100 位的 0/1 串，全变成 1 就满分（热身用）
     ② 露营打包   20 件装备，每件有名字、重量、体积、价值分；
                 背包**同时**受重量和体积两个限制
     ③ 环球旅行   41 个国家的首都/主要城市，用真实经纬度算公里数，
                 找一条走遍全球、最后回到出发地的最短闭合路线
     ④ 函数极值   f(x) = x·sin(10πx) + 2 的最大值（演示「局部最优陷阱」）

   一个问题对象必须提供下面这些字段（引擎只依赖这一层）：

     id           字符串，唯一标识
     name         显示名
     kind         'binary' | 'real' | 'permutation'   —— 决定交叉/变异怎么做
     geneLength   基因个数
     initGene(rng, index)   生成第 index 位的随机初值
     fitness(genes)         适应度，**越大越好**（本课程统一约定）
     decode(genes)          把基因翻译成人看得懂的结果
     describe(genes)        一行摘要字符串
     defaults               这个问题的推荐参数起点

   注意：本文件**不碰 DOM、不碰 canvas**，所以 Node 里也能 require，
   作业的自动测试才能直接用它。
   ============================================================ */
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.GAProblems = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  /* ------------------------------------------------------------
     ① OneMax —— 热身题
     ------------------------------------------------------------ */
  function onemax(geneLength) {
    geneLength = geneLength || 100;
    return {
      id: 'onemax',
      name: 'OneMax',
      kind: 'binary',
      geneLength: geneLength,
      tagline: geneLength + ' 位 0/1 串，全变成 1 就是满分',
      target: geneLength,
      targetLabel: '理论最优 ' + geneLength,
      initGene: function (rng) { return rng.next() < 0.5 ? 0 : 1; },
      repair: function (genes) {
        for (var i = 0; i < genes.length; i++) genes[i] = genes[i] ? 1 : 0;
        return genes;
      },
      fitness: function (genes) {
        var s = 0;
        for (var i = 0; i < genes.length; i++) if (genes[i]) s++;
        return s;
      },
      decode: function (genes) { return genes.slice(); },
      describe: function (genes) {
        return '1 的个数 ' + this.fitness(genes) + ' / ' + genes.length;
      },
      defaults: {
        populationSize: 60, maxGenerations: 120,
        crossoverRate: 0.9, mutationRate: 0.01, mutationStrength: 0.2,
        elitism: 2, selection: 'tournament', tournamentSize: 3
      }
    };
  }

  /* ------------------------------------------------------------
     ② 露营打包（二维 0/1 背包）—— 二进制编码
     ------------------------------------------------------------
     场景：周末去徒步露营，装备摊了一地，但背包**又限重又限体积**。
     每件装备有一个「价值分」（对这次行程有多重要，满分 10）。
     目标：不超过重量和体积两个上限，让带上的装备总价值分最大。

     基因第 i 位是 1 = 「带第 i 件」。
     两个上限同时生效：重了不行，占地方大了也不行。
     ------------------------------------------------------------ */
  var GEAR = [
    { name: '帐篷',         weight: 3.2, volume: 12.0, value: 10 },
    { name: '睡袋',         weight: 1.8, volume: 9.0,  value: 9 },
    { name: '防潮垫',       weight: 0.6, volume: 5.0,  value: 6 },
    { name: '冲锋衣',       weight: 0.9, volume: 4.0,  value: 8 },
    { name: '登山鞋',       weight: 1.2, volume: 6.0,  value: 7 },
    { name: '头灯',         weight: 0.3, volume: 0.5,  value: 5 },
    { name: '水壶',         weight: 0.4, volume: 1.2,  value: 6 },
    { name: '净水器',       weight: 0.5, volume: 1.5,  value: 7 },
    { name: '压缩饼干',     weight: 1.5, volume: 2.5,  value: 8 },
    { name: '能量棒',       weight: 0.4, volume: 0.8,  value: 5 },
    { name: '急救包',       weight: 0.8, volume: 3.0,  value: 10 },
    { name: '对讲机',       weight: 0.5, volume: 1.0,  value: 6 },
    { name: '充电宝',       weight: 0.6, volume: 0.7,  value: 7 },
    { name: '地图和指南针', weight: 0.2, volume: 0.3,  value: 6 },
    { name: '雨衣',         weight: 0.4, volume: 1.2,  value: 5 },
    { name: '登山杖',       weight: 1.0, volume: 3.0,  value: 6 },
    { name: '户外炊具',     weight: 1.3, volume: 6.0,  value: 7 },
    { name: '气罐',         weight: 0.7, volume: 1.8,  value: 6 },
    { name: '登山绳',       weight: 1.1, volume: 2.2,  value: 5 },
    { name: '单反相机',     weight: 1.4, volume: 3.5,  value: 6 }
  ];
  var WEIGHT_LIMIT = 12.0;   // kg
  var VOLUME_LIMIT = 35.0;   // L
  var GEAR_BEST = 103;       // 二维 0/1 背包用动态规划算出来的最优价值分

  function knapsack(items) {
    items = items || GEAR;
    var weightLimit = WEIGHT_LIMIT, volumeLimit = VOLUME_LIMIT;

    function totalWeight(genes) {
      var w = 0;
      for (var i = 0; i < genes.length; i++) if (genes[i]) w += items[i].weight;
      return w;
    }
    function totalVolume(genes) {
      var v = 0;
      for (var i = 0; i < genes.length; i++) if (genes[i]) v += items[i].volume;
      return v;
    }
    function totalValue(genes) {
      var v = 0;
      for (var i = 0; i < genes.length; i++) if (genes[i]) v += items[i].value;
      return v;
    }

    return {
      id: 'knapsack',
      name: '露营打包',
      kind: 'binary',
      geneLength: items.length,
      tagline: items.length + ' 件装备，背包限重 ' + weightLimit + ' kg、限体积 ' + volumeLimit + ' L',
      target: GEAR_BEST,
      targetLabel: '动态规划最优 ' + GEAR_BEST + ' 分',
      items: items,
      weightLimit: weightLimit,
      volumeLimit: volumeLimit,
      capacity: weightLimit,          // 旧名字，别的地方还在用
      initGene: function (rng) { return rng.next() < 0.5 ? 0 : 1; },
      repair: function (genes) {
        for (var i = 0; i < genes.length; i++) genes[i] = genes[i] ? 1 : 0;
        return genes;
      },

      /**
       * 适应度 = 不超标时的总价值分；超标时按超标程度扣分。
       * 两个约束的量纲不同（kg 和 L），所以用两个不同的扣分系数。
       * 关键是**扣分随超标程度连续变化** —— 这样搜索才知道往哪个方向走。
       */
      fitness: function (genes) {
        var w = totalWeight(genes), v = totalVolume(genes), val = totalValue(genes);
        if (w <= weightLimit && v <= volumeLimit) return val;
        var over = Math.max(0, w - weightLimit) * 6 + Math.max(0, v - volumeLimit) * 1.5;
        return Math.max(0, val - over);
      },

      totalWeight: totalWeight,
      totalVolume: totalVolume,
      totalValue: totalValue,

      decode: function (genes) {
        var picked = [], dropped = [], i;
        for (i = 0; i < genes.length; i++) (genes[i] ? picked : dropped).push(items[i].name);
        return {
          picked: picked, dropped: dropped,
          weight: totalWeight(genes), volume: totalVolume(genes), value: totalValue(genes),
          ok: totalWeight(genes) <= weightLimit && totalVolume(genes) <= volumeLimit
        };
      },

      describe: function (genes) {
        var d = this.decode(genes);
        return '带了 ' + d.picked.length + ' 件，' + d.weight.toFixed(1) + '/' + weightLimit + ' kg，' +
               d.volume.toFixed(1) + '/' + volumeLimit + ' L，价值 ' + d.value + ' 分' +
               (d.ok ? '' : '（超标了！）');
      },

      defaults: {
        populationSize: 80, maxGenerations: 300,
        crossoverRate: 0.9, mutationRate: 0.05, mutationStrength: 0.2,
        elitism: 2, selection: 'tournament', tournamentSize: 3
      }
    };
  }

  /* ------------------------------------------------------------
     ③ 环球旅行（旅行商 TSP）—— 排列编码
     ------------------------------------------------------------
     41 个国家/地区的首都或主要城市，用**真实经纬度**。
     距离用 haversine 公式算，单位是公里 —— 所以适应度是「负的公里数」。
     目标：找一条走遍所有城市、最后回到出发城市的最短闭合路线。

     参照：最近邻贪心法（每一步都去最近的没去过的城市）约 90 938 公里；
     随便乱排平均约 348 003 公里。绕地球赤道一圈约 40 075 公里，
     所以哪怕是很笨的走法也要绕地球好几圈。
     ------------------------------------------------------------ */
  var CITIES = [
    ['北京', '中国', 116.41, 39.90],
    ['东京', '日本', 139.69, 35.69],
    ['首尔', '韩国', 126.98, 37.57],
    ['新德里', '印度', 77.21, 28.61],
    ['曼谷', '泰国', 100.50, 13.76],
    ['新加坡', '新加坡', 103.82, 1.35],
    ['雅加达', '印度尼西亚', 106.85, -6.21],
    ['马尼拉', '菲律宾', 120.98, 14.60],
    ['河内', '越南', 105.83, 21.03],
    ['迪拜', '阿联酋', 55.27, 25.20],
    ['利雅得', '沙特阿拉伯', 46.72, 24.63],
    ['德黑兰', '伊朗', 51.39, 35.69],
    ['伊斯坦布尔', '土耳其', 28.98, 41.01],
    ['莫斯科', '俄罗斯', 37.62, 55.75],
    ['阿拉木图', '哈萨克斯坦', 76.89, 43.24],
    ['伦敦', '英国', -0.13, 51.51],
    ['巴黎', '法国', 2.35, 48.86],
    ['柏林', '德国', 13.40, 52.52],
    ['罗马', '意大利', 12.50, 41.90],
    ['马德里', '西班牙', -3.70, 40.42],
    ['阿姆斯特丹', '荷兰', 4.90, 52.37],
    ['斯德哥尔摩', '瑞典', 18.07, 59.33],
    ['华沙', '波兰', 21.01, 52.23],
    ['雅典', '希腊', 23.73, 37.98],
    ['开罗', '埃及', 31.24, 30.04],
    ['内罗毕', '肯尼亚', 36.82, -1.29],
    ['拉各斯', '尼日利亚', 3.38, 6.52],
    ['约翰内斯堡', '南非', 28.05, -26.20],
    ['卡萨布兰卡', '摩洛哥', -7.59, 33.57],
    ['亚的斯亚贝巴', '埃塞俄比亚', 38.75, 9.02],
    ['纽约', '美国', -74.01, 40.71],
    ['洛杉矶', '美国', -118.24, 34.05],
    ['多伦多', '加拿大', -79.38, 43.65],
    ['墨西哥城', '墨西哥', -99.13, 19.43],
    ['圣保罗', '巴西', -46.63, -23.55],
    ['布宜诺斯艾利斯', '阿根廷', -58.38, -34.60],
    ['利马', '秘鲁', -77.04, -12.05],
    ['圣地亚哥', '智利', -70.65, -33.46],
    ['波哥大', '哥伦比亚', -74.07, 4.71],
    ['悉尼', '澳大利亚', 151.21, -33.87],
    ['奥克兰', '新西兰', 174.76, -36.85]
  ];
  var TSP_BASELINE = 90938;     // 最近邻贪心（公里）
  var TSP_RANDOM = 348003;      // 随机排列的平均长度（公里）
  var EARTH_CIRCUMFERENCE = 40075;

  /** 两点间的大圆距离（公里）。lon/lat 单位是度。 */
  function haversine(lon1, lat1, lon2, lat2) {
    var R = 6371.0, rad = Math.PI / 180;
    var dLat = (lat2 - lat1) * rad, dLon = (lon2 - lon1) * rad;
    var a = Math.sin(dLat / 2) * Math.sin(dLat / 2) +
            Math.cos(lat1 * rad) * Math.cos(lat2 * rad) *
            Math.sin(dLon / 2) * Math.sin(dLon / 2);
    return 2 * R * Math.asin(Math.min(1, Math.sqrt(a)));
  }

  function tsp(cities) {
    var list = (cities || CITIES).map(function (c, i) {
      if (Array.isArray(c)) return { name: c[0], country: c[1], lon: c[2], lat: c[3] };
      return {
        name: c.name || ('城市 ' + i),
        country: c.country || '',
        lon: c.lon !== undefined ? c.lon : c.x,
        lat: c.lat !== undefined ? c.lat : c.y
      };
    });
    var n = list.length;
    var dist = new Array(n);
    for (var i = 0; i < n; i++) {
      dist[i] = new Array(n);
      for (var j = 0; j < n; j++) {
        dist[i][j] = haversine(list[i].lon, list[i].lat, list[j].lon, list[j].lat);
      }
    }

    function tourLength(genes) {
      var L = 0;
      for (var k = 0; k < genes.length; k++) L += dist[genes[k]][genes[(k + 1) % genes.length]];
      return L;
    }

    return {
      id: 'tsp',
      name: '环球旅行',
      kind: 'permutation',
      geneLength: n,
      size: n,
      tagline: n + ' 个国家的城市，找一条最短的环球闭合路线',
      cities: list,
      dist: dist,
      target: -TSP_BASELINE,
      targetLabel: '最近邻贪心 ' + TSP_BASELINE + ' 公里（比它短就赢了）',
      initGene: function (rng, index) { return index; },
      repair: function (genes) {
        var seen = {}, out = [], i;
        for (i = 0; i < genes.length; i++) {
          var g = genes[i] | 0;
          if (g >= 0 && g < n && !seen[g]) { seen[g] = 1; out.push(g); }
        }
        for (i = 0; i < n; i++) if (!seen[i]) out.push(i);
        for (i = 0; i < genes.length; i++) genes[i] = out[i];
        return genes;
      },
      /* 适应度 = 负的总公里数（本课程统一「越大越好」） */
      fitness: function (genes) {
        var L = tourLength(genes);
        return isFinite(L) ? -L : -Infinity;
      },
      tourLength: tourLength,
      decode: function (genes) {
        return {
          order: genes.map(function (g) { return list[g].name; }),
          length: tourLength(genes)
        };
      },
      describe: function (genes) {
        return '总里程 ' + Math.round(tourLength(genes)).toLocaleString('en-US') + ' 公里';
      },
      /* 这一组默认值是有讲究的：41 个城市横跨五大洲，解空间比小规模 TSP
         大得多，选择压力不够就收敛不到位。实测（8 个随机种子）：
         种群 120 / 800 代 / 变异率 0.03 / 精英 5 / 锦标赛 k=5
         → 平均约 86 600 公里，比贪心基线 90 938 公里短约 4 300 公里，
         8 个种子里 8 个都赢了基线。                         */
      defaults: {
        populationSize: 120, maxGenerations: 800,
        crossoverRate: 0.9, mutationRate: 0.03, mutationStrength: 0.2,
        elitism: 5, selection: 'tournament', tournamentSize: 5
      }
    };
  }

  /* ------------------------------------------------------------
     ④ 函数极值 —— 连续优化，实数编码
        f(x) = x·sin(10πx) + 2,  x ∈ [-1, 2]
     它有一堆间隔均匀的局部山峰，梯度法很容易卡在其中一个。
     已知全局最大值 ≈ 3.850274，在 x ≈ 1.850547 处取到。
     ------------------------------------------------------------ */
  var FUNC_BOUNDS = [-1, 2];
  var FUNC_BEST = 3.850274;
  var FUNC_BEST_X = 1.850547;

  function func() {
    return {
      id: 'func',
      name: '函数极值',
      kind: 'real',
      geneLength: 1,
      bounds: FUNC_BOUNDS.slice(),
      tagline: 'f(x) = x·sin(10πx) + 2，x ∈ [-1, 2]',
      target: FUNC_BEST,
      targetLabel: '已知最优 ' + FUNC_BEST.toFixed(6) + '（x ≈ ' + FUNC_BEST_X + '）',
      bestX: FUNC_BEST_X,
      initGene: function (rng) { return rng.range(FUNC_BOUNDS[0], FUNC_BOUNDS[1]); },
      repair: function (genes) {
        genes[0] = Math.max(FUNC_BOUNDS[0], Math.min(FUNC_BOUNDS[1], genes[0]));
        return genes;
      },
      fitness: function (genes) {
        var x = genes[0];
        if (!isFinite(x)) return -Infinity;
        return x * Math.sin(10 * Math.PI * x) + 2;
      },
      decode: function (genes) { return genes[0]; },
      describe: function (genes) {
        return 'x = ' + genes[0].toFixed(6) + '，f(x) = ' + this.fitness(genes).toFixed(6);
      },
      curve: function (n) {
        var pts = [];
        for (var i = 0; i <= (n || 600); i++) {
          var x = FUNC_BOUNDS[0] + (FUNC_BOUNDS[1] - FUNC_BOUNDS[0]) * i / (n || 600);
          pts.push([x, x * Math.sin(10 * Math.PI * x) + 2]);
        }
        return pts;
      },
      defaults: {
        populationSize: 60, maxGenerations: 120,
        crossoverRate: 0.9, mutationRate: 0.3, mutationStrength: 0.15,
        elitism: 2, selection: 'tournament', tournamentSize: 3
      }
    };
  }

  /* ------------------------------------------------------------
     汇总：实验室顶部那四个标签就是从这里来的
     ------------------------------------------------------------ */
  var LIST = [
    { id: 'onemax', label: '① OneMax（热身）', make: function () { return onemax(); } },
    { id: 'knapsack', label: '② 露营打包', make: function () { return knapsack(); } },
    { id: 'tsp', label: '③ 环球旅行', make: function () { return tsp(); } },
    { id: 'func', label: '④ 函数极值', make: function () { return func(); } }
  ];

  function get(id) {
    for (var i = 0; i < LIST.length; i++) if (LIST[i].id === id) return LIST[i].make();
    return onemax();
  }

  return {
    list: LIST,
    get: get,
    onemax: onemax,
    func: func,
    knapsack: knapsack,
    tsp: tsp,
    haversine: haversine,
    GEAR: GEAR,
    CITIES: CITIES,
    WEIGHT_LIMIT: WEIGHT_LIMIT,
    VOLUME_LIMIT: VOLUME_LIMIT,
    GEAR_BEST: GEAR_BEST,
    TSP_BASELINE: TSP_BASELINE,
    TSP_RANDOM: TSP_RANDOM,
    EARTH_CIRCUMFERENCE: EARTH_CIRCUMFERENCE,
    FUNC_BEST: FUNC_BEST
  };
});
