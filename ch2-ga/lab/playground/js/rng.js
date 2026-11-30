/* ============================================================
   rng.js —— 可复现的伪随机数发生器
   ------------------------------------------------------------
   遗传算法是随机算法：同一个程序跑两遍，结果可能完全不同。
   做对照实验时这是灾难 —— 你没法判断曲线变化是「参数改了」
   还是「运气不同」。

   解决办法：把随机源换成「种子确定的伪随机数」。
   同一个种子 → 同一串随机数 → 同一次实验结果一模一样。

   实现用 mulberry32（32 位整数运算，短小、够均匀、够快）。
   浏览器和 Node 都能加载（UMD 风格，零依赖）。
   ============================================================ */
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.GARng = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  /* 把任意种子（数字 / 字符串）压成一个 32 位无符号整数。
     用 xorshift 做一次哈希，避免 1、2、3 这种相邻种子产生相似的序列。 */
  function normalizeSeed(seed) {
    if (seed === undefined || seed === null || seed === '') seed = 42;
    var h = 2166136261 >>> 0;                      // FNV-1a 偏移基数
    var s = String(seed);
    for (var i = 0; i < s.length; i++) {
      h ^= s.charCodeAt(i);
      h = Math.imul(h, 16777619) >>> 0;
    }
    return h >>> 0;
  }

  /* mulberry32：状态是一个 32 位整数，每次调用推进一次并返回 [0,1) */
  function mulberry32(a) {
    return function () {
      a = (a + 0x6D2B79F5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  /**
   * 创建一个随机数发生器。
   * @param {number|string} seed 随机种子，同一个种子永远给同一串数
   */
  function createRNG(seed) {
    var raw = normalizeSeed(seed);
    var next01 = mulberry32(raw);
    var spare = null;      // Box-Muller 一次生成两个正态数，缓存第二个

    var rng = {
      seed: seed,

      /** [0, 1) 之间的浮点数 */
      next: next01,

      /** [0, n) 之间的整数 */
      int: function (n) {
        return Math.floor(next01() * n);
      },

      /** [lo, hi) 之间的浮点数 */
      range: function (lo, hi) {
        return lo + next01() * (hi - lo);
      },

      /** 数组里随机取一个 */
      pick: function (arr) {
        return arr[Math.floor(next01() * arr.length)];
      },

      /** 返回打乱后的新数组（不修改入参） */
      shuffle: function (arr) {
        var a = arr.slice();
        for (var i = a.length - 1; i > 0; i--) {
          var j = Math.floor(next01() * (i + 1));
          var t = a[i]; a[i] = a[j]; a[j] = t;
        }
        return a;
      },

      /** 标准正态分布 N(0, 1)，用 Box-Muller 变换 */
      gauss: function () {
        if (spare !== null) { var s = spare; spare = null; return s; }
        var u = 0, v = 0, r = 0;
        do {
          u = next01() * 2 - 1;
          v = next01() * 2 - 1;
          r = u * u + v * v;
        } while (r === 0 || r >= 1);
        var f = Math.sqrt(-2 * Math.log(r) / r);
        spare = v * f;
        return u * f;
      },

      /** 是否以概率 p 命中 */
      chance: function (p) {
        return next01() < p;
      }
    };

    return rng;
  }

  return {
    createRNG: createRNG,
    normalizeSeed: normalizeSeed
  };
});
