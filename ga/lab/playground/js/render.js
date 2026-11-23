/* ============================================================
   render.js —— 主画布的可视化（互动实验台和结果回放共用）
   ------------------------------------------------------------
   设计原则只有一条：**不用看文档也能看懂这张图在说什么。**

   四个问题都是具体场景，画法也尽量往「看得见的东西」上靠：

     ① OneMax    一排大格子（蓝=1，灰=0）+ 整个种群 + 适应度分布
     ② 露营打包   一张「重量 × 体积」图：绿色方框是装得下的区域，
                 每件装备按名字标出来；右边是限额进度条 + 装备清单
     ③ 环球旅行   一张世界地图（Miller 投影），城市带名字，
                 蓝线是当前最短路线，右边是完整路线顺序
     ④ 函数极值   目标函数曲线 + 种群散点 + 局部山峰 + 底部地毯图

   版式统一：标题区 50px + 主图 + 图例区 34px。

   另外提供两个「说人话」的接口：
     Render.info(problem)              场景 / 事实 / 术语 / 怎么看图
     Render.narrate(problem, pop, gen) 用大白话描述「现在发生了什么」

   底图数据在 worldmap.js（Natural Earth 110m，公有领域，已抽稀）。
   ============================================================ */
(function (root, factory) {
  var api = factory(root.Charts, root.WORLD_LAND);
  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  } else {
    root.Render = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function (Charts, RAW_LAND) {
  'use strict';

  var FONT = '-apple-system,BlinkMacSystemFont,"PingFang SC","Microsoft YaHei",sans-serif';
  var MONO = '"SF Mono","JetBrains Mono",Menlo,Consolas,monospace';

  var HEADER = 50;
  var LEGEND = 34;

  function funcValue(x) { return x * Math.sin(10 * Math.PI * x) + 2; }

  /* ============================================================
     标准化：把「JS 里的驼峰」和「日志里的下划线」统一成一种
     ============================================================ */

  function pick() {
    for (var i = 0; i < arguments.length; i++) {
      if (arguments[i] !== undefined && arguments[i] !== null) return arguments[i];
    }
    return null;
  }

  function normalizeProblem(p) {
    if (!p) return null;

    var items = p.items || null;
    if (items && items.length && Array.isArray(items[0])) {
      /* 兼容旧格式：[[重量, 价值], ...] */
      items = items.map(function (it, i) {
        return { name: '装备 ' + i, weight: it[0], value: it[1], volume: 0 };
      });
    }

    var cities = p.cities || null;
    if (cities && cities.length) {
      cities = cities.map(function (c, i) {
        if (Array.isArray(c)) {
          /* 旧格式：["名字", 经度, 纬度] 或 [x, y] */
          if (c.length >= 3) return { name: c[0], country: '', lon: c[1], lat: c[2] };
          return { name: '城市 ' + i, country: '', lon: c[0], lat: c[1] };
        }
        return {
          name: c.name || ('城市 ' + i),
          country: c.country || '',
          lon: pick(c.lon, c.x, 0),
          lat: pick(c.lat, c.y, 0)
        };
      });
    }

    return {
      id: p.id,
      name: p.name || p.id,
      kind: p.kind || 'binary',
      geneLength: pick(p.geneLength, p.gene_length, 0),
      target: pick(p.target),
      targetLabel: p.targetLabel || p.target_label || '',
      bounds: p.bounds || null,
      items: items,
      weightLimit: pick(p.weightLimit, p.weight_limit, p.capacity),
      volumeLimit: pick(p.volumeLimit, p.volume_limit),
      cities: cities,
      curve: p.curve || null,
      tagline: p.tagline || ''
    };
  }

  function normalizeGenes(kind, genes) {
    if (typeof genes === 'string') {
      var out = new Array(genes.length);
      for (var i = 0; i < genes.length; i++) out[i] = genes.charCodeAt(i) === 49 ? 1 : 0;
      return out;
    }
    return genes;
  }

  function normalizePopulation(kind, population) {
    return (population || []).map(function (ind) {
      return { genes: normalizeGenes(kind, ind.genes), fitness: ind.fitness };
    });
  }

  /* ============================================================
     通用小工具
     ============================================================ */

  function findBest(pop) {
    var best = pop[0];
    for (var i = 1; i < pop.length; i++) if (pop[i].fitness > best.fitness) best = pop[i];
    return best;
  }

  function fmtNum(v, dec) {
    if (v === null || v === undefined || !isFinite(v)) return '—';
    var a = Math.abs(v);
    if (a >= 1e6) return v.toExponential(2);
    if (dec !== undefined) return v.toFixed(dec);
    if (a >= 1000) return Math.round(v).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
    if (a >= 100) return v.toFixed(1);
    if (a >= 1) return v.toFixed(3);
    return v.toFixed(6);
  }

  function head(ctx, c, t, title, sub) {
    ctx.fillStyle = t.ink2;
    ctx.font = '600 14px ' + FONT;
    ctx.textAlign = 'left'; ctx.textBaseline = 'top';
    ctx.fillText(title, 14, 10);
    if (sub) {
      ctx.fillStyle = t.ink4;
      ctx.font = '11.5px ' + FONT;
      ctx.fillText(sub, 14, 30);
    }
  }

  function legend(ctx, c, t, items, note) {
    var y = c.h - LEGEND + 8;
    ctx.strokeStyle = t.line; ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(0, c.h - LEGEND + 0.5); ctx.lineTo(c.w, c.h - LEGEND + 0.5);
    ctx.stroke();

    var x = 14;
    ctx.font = '11.5px ' + FONT;
    ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
    items.forEach(function (it) {
      ctx.fillStyle = toneColor(t, it.tone);
      ctx.beginPath(); ctx.arc(x + 4, y, 4, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = t.ink3;
      ctx.fillText(it.label, x + 13, y + 0.5);
      x += 13 + ctx.measureText(it.label).width + 18;
    });
    if (note) {
      ctx.fillStyle = t.ink4;
      ctx.textAlign = 'right';
      ctx.fillText(note, c.w - 14, y + 0.5);
      ctx.textAlign = 'left';
    }
  }

  function toneColor(t, tone) {
    if (tone === 'blue') return t.blue;
    if (tone === 'good') return t.good;
    if (tone === 'bad') return t.bad;
    if (tone === 'warn') return t.warn;
    if (tone === 'muted') return t.ink4;
    return t.line;
  }

  /**
   * 进度条。frac 就是「占满整条的百分之多少」，0..1 之外的会夹住。
   * 注意：整条 = 1.0，这样在它上面画的参考虚线才和填充长度是同一把尺子。
   */
  function barFrac(ctx, x, y, w, h, frac, color, track, radius) {
    ctx.fillStyle = track;
    Charts.roundRect(ctx, x, y, w, h, radius || 4); ctx.fill();
    frac = Math.max(0, Math.min(1, frac));
    var ww = w * frac;
    if (ww > 0.5) {
      ctx.fillStyle = color;
      Charts.roundRect(ctx, x, y, ww, h, radius || 4); ctx.fill();
    }
  }

  function dashed(ctx, x1, y1, x2, y2, color, dash) {
    ctx.save();
    ctx.setLineDash(dash || [5, 4]);
    ctx.strokeStyle = color; ctx.lineWidth = 1.3;
    ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
    ctx.restore();
  }

  function emptyMessage(ctx, c, t, text) {
    ctx.fillStyle = t.ink4;
    ctx.font = '13px ' + FONT;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(text || '没有数据', c.w / 2, c.h / 2);
  }

  function wrapText(ctx, text, x, y, maxW, lineH) {
    var lines = wrapLines(ctx, text, maxW);
    for (var i = 0; i < lines.length; i++) ctx.fillText(lines[i], x, y + i * lineH);
    return lines.length;
  }

  /** 按宽度折行，返回每一行的字符串 */
  function wrapLines(ctx, text, maxW) {
    var out = [], line = '';
    for (var i = 0; i < text.length; i++) {
      var test = line + text[i];
      if (ctx.measureText(test).width > maxW && line) {
        out.push(line); line = text[i];
      } else { line = test; }
    }
    if (line) out.push(line);
    return out;
  }

  function bitDiversity(pop, L) {
    if (pop.length < 2 || !L) return 0;
    var total = 0;
    for (var k = 0; k < L; k++) {
      var ones = 0;
      for (var i = 0; i < pop.length; i++) if (pop[i].genes[k]) ones++;
      var q = ones / pop.length;
      total += (q <= 0 || q >= 1) ? 0
        : (-q * Math.log(q) - (1 - q) * Math.log(1 - q)) / Math.LN2;
    }
    return total / L;
  }

  /* ============================================================
     ① OneMax
     ============================================================ */

  function drawBits(ctx, c, p, pop, t) {
    var L = p.geneLength || pop[0].genes.length;
    var best = findBest(pop);
    var ones = 0;
    for (var i = 0; i < best.genes.length; i++) if (best.genes[i]) ones++;

    head(ctx, c, t,
      '当前最优个体：' + ones + ' / ' + L + ' 位已经是 1',
      '上面那排大格子就是它　｜　蓝格 = 1（对），灰格 = 0（还差）　｜　目标 ' +
      (p.target || L) + ' 位全 1');

    var left = 14, right = 14;
    var W = c.w - left - right;
    var yBest = HEADER + 8;
    var bestH = 26;
    var cw = W / L;
    var showDigit = cw >= 11;
    for (var k = 0; k < L; k++) {
      var x = left + k * cw;
      ctx.fillStyle = best.genes[k] ? t.blue : (t.dark ? '#2a3147' : '#e4e8f1');
      ctx.fillRect(x, yBest, Math.max(1, cw - 1), bestH);
      if (showDigit) {
        ctx.fillStyle = best.genes[k] ? '#fff' : t.ink4;
        ctx.font = '700 11px ' + MONO;
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillText(best.genes[k] ? '1' : '0', x + cw / 2, yBest + bestH / 2);
      }
    }

    var histH = Math.min(110, Math.max(70, c.h * 0.22));
    var histTop = c.h - LEGEND - histH - 26;

    var rowsTop = yBest + bestH + 26;
    var rowsAvail = Math.max(24, histTop - rowsTop - 30);
    var total = pop.length;
    var maxRows = Math.max(1, Math.min(total, 40, Math.floor(rowsAvail / 4)));
    var rowH = Math.max(3, Math.min(7, Math.floor(rowsAvail / maxRows) - 1));
    var gap = rowH >= 4 ? 1 : 0;

    ctx.fillStyle = t.ink4;
    ctx.font = '10.5px ' + FONT;
    ctx.textAlign = 'left'; ctx.textBaseline = 'bottom';
    ctx.fillText('↓ 整个种群：每行一个个体（按适应度从高到低排）' +
      (maxRows < total ? '，抽样 ' + maxRows + ' / ' + total + ' 个' : '，共 ' + total + ' 个'),
      left, rowsTop - 6);

    var order = pop.map(function (_ind, i) { return i; })
      .sort(function (a, b) { return pop[b].fitness - pop[a].fitness; })
      .slice(0, maxRows);

    for (var r = 0; r < order.length; r++) {
      var ind = pop[order[r]];
      var yy = rowsTop + r * (rowH + gap);
      for (var kk = 0; kk < L; kk++) {
        ctx.fillStyle = ind.genes[kk] ? t.blue : (t.dark ? '#232a3d' : '#eef1f7');
        ctx.fillRect(left + kk * cw, yy, Math.max(1, cw - 0.6), rowH);
      }
    }

    var bins = 26;
    var counts = new Array(bins).fill(0);
    var hi = p.target || L;
    for (var q = 0; q < pop.length; q++) {
      var idx = Math.floor((pop[q].fitness / hi) * bins);
      if (idx < 0) idx = 0;
      if (idx >= bins) idx = bins - 1;
      counts[idx]++;
    }
    var maxCount = Math.max.apply(null, counts) || 1;
    var hx = left + 22, hw = W - 22, hh = histH, hy = histTop;

    ctx.fillStyle = t.ink4;
    ctx.font = '10.5px ' + FONT;
    ctx.textAlign = 'left'; ctx.textBaseline = 'bottom';
    ctx.fillText('↓ 种群适应度分布（横轴 = 适应度，柱子高 = 有多少个个体在这个水平）', left, hy - 6);

    var slot = hw / bins;
    for (var b = 0; b < bins; b++) {
      if (counts[b] === 0) continue;
      var h = (counts[b] / maxCount) * hh;
      var isBestBin = b >= Math.floor((best.fitness / hi) * bins);
      ctx.fillStyle = isBestBin ? t.good : t.blue;
      ctx.globalAlpha = isBestBin ? 0.85 : 0.5;
      Charts.roundRect(ctx, hx + b * slot + 1, hy + hh - h, Math.max(2, slot - 2), h, 3);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    ctx.strokeStyle = t.line;
    ctx.beginPath();
    ctx.moveTo(hx + 0.5, hy); ctx.lineTo(hx + 0.5, hy + hh); ctx.lineTo(hx + hw, hy + hh);
    ctx.stroke();

    ctx.fillStyle = t.ink4;
    ctx.font = '10px ' + FONT;
    ctx.textAlign = 'center'; ctx.textBaseline = 'top';
    for (var tick = 0; tick <= 5; tick++) {
      ctx.fillText(String(Math.round(hi * tick / 5)), hx + hw * tick / 5, hy + hh + 3);
    }
    ctx.textAlign = 'right';
    ctx.fillText(String(maxCount), hx - 4, hy + 1);
    ctx.fillText('0', hx - 4, hy + hh - 10);

    var bx0 = hx + hw * Math.min(1, best.fitness / hi);
    dashed(ctx, bx0, hy - 2, bx0, hy + hh, t.good, [4, 3]);
    ctx.fillStyle = t.good; ctx.font = '700 10px ' + FONT;
    ctx.textAlign = 'right'; ctx.textBaseline = 'bottom';
    ctx.fillText('最优 ' + ones + '/' + L, Math.min(hx + hw, bx0 + 56), hy - 8);

    var dv = bitDiversity(pop, L);
    legend(ctx, c, t, [
      { tone: 'blue', label: '基因 = 1' },
      { tone: 'line', label: '基因 = 0' },
      { tone: 'good', label: '最优值（绿线）' },
      { tone: 'muted', label: '行越靠下，适应度越低' }
    ], '多样性 ' + dv.toFixed(3) + (dv < 0.05 ? '（已耗尽）' : dv < 0.2 ? '（偏低）' : '（健康）'));
  }

  /* ============================================================
     ② 露营打包（二维 0/1 背包）
     ------------------------------------------------------------
     横轴重量、纵轴体积。绿色方框 = 两个上限围出来的「装得下」区域。
     点带名字，一眼能看出「哪几件太占地方」。
     ============================================================ */

  function decodeGear(p, genes) {
    var picked = [], dropped = [], w = 0, v = 0, val = 0;
    for (var i = 0; i < genes.length; i++) {
      var it = p.items[i];
      if (!it) continue;
      if (genes[i]) {
        picked.push(it.name); w += it.weight; v += it.volume; val += it.value;
      } else {
        dropped.push(it.name);
      }
    }
    var WL = p.weightLimit || 12, VL = p.volumeLimit || 35;
    return {
      picked: picked, dropped: dropped, weight: w, volume: v, value: val,
      ok: w <= WL && v <= VL
    };
  }

  function drawKnapsack(ctx, c, p, pop, t) {
    var items = p.items || [];
    if (!items.length) { emptyMessage(ctx, c, t, '这份日志里没有装备清单'); return; }
    var WL = p.weightLimit || 12, VL = p.volumeLimit || 35;
    var best = findBest(pop);
    var d = decodeGear(p, best.genes);

    head(ctx, c, t,
      '露营打包：每件装备「带」或「不带」，让总价值分最大，且不超重、不超体积',
      '当前最优：带 ' + d.picked.length + ' 件，' + d.weight.toFixed(1) + '/' + WL + ' kg，' +
      d.volume.toFixed(1) + '/' + VL + ' L，共 ' + d.value + ' 分' +
      (d.ok ? '' : '（超标了！）') + (p.target ? '　｜　已知最优 ' + p.target + ' 分' : ''));

    var rightW = Math.max(200, Math.min(280, c.w * 0.25));
    var padL = 16, padT = HEADER + 8;
    var stackH = 86;                       // 底部两条「背包占用」条
    var padB = LEGEND + stackH + 14;
    var W = c.w - padL - rightW - 40;
    var H = c.h - padT - padB;
    if (W < 200 || H < 80) { emptyMessage(ctx, c, t, '画布太小'); return; }

    /* ---------------- 左：装备清单（一行 = 一个基因位） ---------------- */
    var cols = 2;
    var perCol = Math.ceil(items.length / cols);
    var colW = W / cols;
    var headH = 18;
    var rowH = Math.min(26, (H - headH) / perCol);
    if (rowH < 13) { perCol = items.length; cols = 1; colW = W; rowH = Math.min(26, (H - headH) / perCol); }

    var order = items.map(function (it, i) { return i; });
    /* 按价值分从高到低排，重要的排在上面；「基因位」列仍然写它真实的编号 */
    order.sort(function (a, b) { return items[b].value - items[a].value; });

    var COLS = [
      { k: 'bit',   t: '基因位', w: 42,  align: 'left' },
      { k: 'take',  t: '',       w: 20,  align: 'center' },
      { k: 'name',  t: '装备',   w: 0,   align: 'left' },     // 0 = 占满剩余
      { k: 'w',     t: '重量',   w: 54,  align: 'right' },
      { k: 'v',     t: '体积',   w: 58,  align: 'right' },
      { k: 'val',   t: '价值分', w: 78,  align: 'right' }
    ];

    function drawHeaderRow(x, y, w) {
      ctx.font = '10px ' + FONT;
      ctx.textBaseline = 'bottom';
      var cx = x;
      var fixed = 0;
      COLS.forEach(function (cc) { if (cc.w) fixed += cc.w; });
      COLS.forEach(function (cc) {
        var ww = cc.w || (w - fixed);
        ctx.fillStyle = t.ink4;
        ctx.textAlign = cc.align === 'right' ? 'right' : (cc.align === 'center' ? 'center' : 'left');
        var tx = cc.align === 'right' ? cx + ww - 4 : (cc.align === 'center' ? cx + ww / 2 : cx + 2);
        if (cc.t) ctx.fillText(cc.t, tx, y);
        cx += ww;
      });
      ctx.strokeStyle = t.line;
      ctx.beginPath();
      ctx.moveTo(x, y + 3.5); ctx.lineTo(x + w, y + 3.5); ctx.stroke();
    }

    function drawItemRow(x, y, w, idx) {
      var it = items[idx];
      var taken = !!best.genes[idx];
      var cx = x;
      var fixed = 0;
      COLS.forEach(function (cc) { if (cc.w) fixed += cc.w; });

      /* 选中行给一个浅底 */
      if (taken) {
        ctx.fillStyle = t.dark ? 'rgba(77,107,254,0.14)' : 'rgba(77,107,254,0.08)';
        Charts.roundRect(ctx, x - 3, y + 1, w + 6, rowH - 3, 5);
        ctx.fill();
      }

      /* 价值分的小横条垫在行底 */
      var valRatio = it.value / 10;
      ctx.fillStyle = taken ? t.blue : (t.dark ? '#2a3147' : '#dfe4ee');
      ctx.globalAlpha = taken ? 0.55 : 0.35;
      Charts.roundRect(ctx, x - 3, y + rowH - 4, Math.max(2, (w + 6) * valRatio), 2.5, 2);
      ctx.fill();
      ctx.globalAlpha = 1;

      ctx.textBaseline = 'middle';
      var yMid = y + rowH / 2 - 1;
      COLS.forEach(function (cc) {
        var ww = cc.w || (w - fixed);
        var tx = cc.align === 'right' ? cx + ww - 4 : (cc.align === 'center' ? cx + ww / 2 : cx + 3);
        ctx.textAlign = cc.align === 'right' ? 'right' : (cc.align === 'center' ? 'center' : 'left');
        if (cc.k === 'take') {
          ctx.beginPath();
          ctx.arc(cx + ww / 2, yMid, 5.5, 0, Math.PI * 2);
          if (taken) { ctx.fillStyle = t.blue; ctx.fill(); ctx.strokeStyle = t.bg; ctx.lineWidth = 1.4; ctx.stroke(); }
          else { ctx.fillStyle = 'transparent'; ctx.strokeStyle = t.ink4; ctx.lineWidth = 1.2; ctx.stroke(); }
        } else if (cc.k === 'bit') {
          ctx.fillStyle = t.ink4; ctx.font = '10px ' + MONO;
          ctx.fillText('#' + idx, tx, yMid);
        } else if (cc.k === 'name') {
          ctx.fillStyle = taken ? t.ink : t.ink4;
          ctx.font = (taken ? '600 ' : '') + '12px ' + FONT;
          ctx.fillText(it.name, tx, yMid);
        } else if (cc.k === 'w') {
          ctx.fillStyle = taken ? t.ink2 : t.ink4; ctx.font = '11px ' + MONO;
          ctx.fillText(it.weight.toFixed(1) + ' kg', tx, yMid);
        } else if (cc.k === 'v') {
          ctx.fillStyle = taken ? t.ink2 : t.ink4; ctx.font = '11px ' + MONO;
          ctx.fillText(it.volume.toFixed(1) + ' L', tx, yMid);
        } else if (cc.k === 'val') {
          ctx.fillStyle = taken ? t.blue : t.ink4; ctx.font = '700 11.5px ' + MONO;
          ctx.fillText(it.value + ' 分', tx, yMid);
        }
        cx += ww;
      });
    }

    var listTop = padT;
    for (var ci = 0; ci < cols; ci++) {
      var cx0 = padL + ci * colW;
      drawHeaderRow(cx0, listTop + headH, colW - 10);
      var start = ci * perCol;
      for (var r = 0; r < perCol; r++) {
        var oi = start + r;
        if (oi >= order.length) break;
        drawItemRow(cx0, listTop + headH + 6 + r * rowH, colW - 10, order[oi]);
      }
    }

    /* ---------------- 左：底部「背包占用」分解条 ---------------- */
    var stackTop = padT + H + 16;
    var stackW = W;
    var segColors = ['#4d6bfe', '#6d7ffe', '#8a97fe', '#a5affe', '#bcc4ff',
                     '#2f4be0', '#5468e8', '#7484ef', '#94a1f6', '#b3bdfb'];

    function drawStack(label, limit, unit, getter, decimals) {
      var used = 0;
      best.genes.forEach(function (g, i) { if (g) used += getter(items[i]); });
      var over = used > limit;
      ctx.textAlign = 'left'; ctx.textBaseline = 'bottom';
      ctx.fillStyle = t.ink2; ctx.font = '700 11px ' + FONT;
      ctx.fillText(label, padL, stackTop - 3);
      ctx.fillStyle = over ? t.bad : t.ink4; ctx.font = '11px ' + MONO;
      ctx.textAlign = 'right';
      ctx.fillText(used.toFixed(decimals) + ' / ' + limit + ' ' + unit, padL + stackW, stackTop - 3);
      ctx.textAlign = 'left';

      var trackY = stackTop, trackH = 14;
      var span = limit * 1.12;                     // 留 12% 余量，上限线不贴边
      ctx.fillStyle = t.dark ? '#232a3d' : '#eef1f7';
      Charts.roundRect(ctx, padL, trackY, stackW, trackH, 5); ctx.fill();

      /* 每件带上的装备占一段 */
      var x = padL;
      var totalW = stackW / span;
      best.genes.forEach(function (g, i) {
        if (!g) return;
        var seg = getter(items[i]) * totalW;
        if (seg < 0.6) return;
        ctx.fillStyle = segColors[i % segColors.length];
        ctx.fillRect(x, trackY, Math.max(0.6, seg - 0.8), trackH);
        x += seg;
      });
      /* 上限线 */
      var lx = padL + limit * totalW;
      ctx.save();
      ctx.strokeStyle = t.bad; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(lx, trackY - 3); ctx.lineTo(lx, trackY + trackH + 3); ctx.stroke();
      ctx.restore();
      ctx.fillStyle = t.bad; ctx.font = '9.5px ' + FONT;
      ctx.textAlign = lx > padL + stackW - 70 ? 'right' : 'left';
      ctx.textBaseline = 'top';
      ctx.fillText('上限 ' + limit + unit, lx + (lx > padL + stackW - 70 ? -3 : 3), trackY + trackH + 2);
      ctx.textAlign = 'left';
      return used;
    }

    drawStack('重量', WL, 'kg', function (it) { return it.weight; }, 1);
    stackTop += 42;
    drawStack('体积', VL, 'L', function (it) { return it.volume; }, 1);

    /* ---------------- 右：读数字段 ---------------- */
    var rx = padL + W + 34;
    var rw = c.w - rx - 16;
    var ry = HEADER + 8;

    function meter(label, cur, limit, unit, color) {
      ctx.textAlign = 'left'; ctx.textBaseline = 'top';
      ctx.fillStyle = t.ink2; ctx.font = '700 11.5px ' + FONT;
      ctx.fillText(label, rx, ry);
      ctx.fillStyle = cur > limit ? t.bad : t.ink4;
      ctx.font = '11px ' + MONO;
      ctx.textAlign = 'right';
      ctx.fillText(cur.toFixed(1) + ' / ' + limit + ' ' + unit, rx + rw, ry);
      ctx.textAlign = 'left';
      barFrac(ctx, rx, ry + 16, rw, 10, limit ? cur / limit : 0,
              cur > limit ? t.bad : color, t.dark ? '#232a3d' : '#eef1f7', 5);
      ry += 40;
    }

    meter('总重量', d.weight, WL, 'kg', t.blue);
    meter('总体积', d.volume, VL, 'L', t.blue);

    ctx.textAlign = 'left'; ctx.textBaseline = 'top';
    ctx.fillStyle = t.ink2; ctx.font = '700 11.5px ' + FONT;
    ctx.fillText('总价值分', rx, ry);
    ctx.fillStyle = t.ink4; ctx.font = '11px ' + MONO;
    ctx.textAlign = 'right';
    ctx.fillText(d.value + (p.target ? ' / ' + p.target : ''), rx + rw, ry);
    ctx.textAlign = 'left';
    barFrac(ctx, rx, ry + 16, rw, 10, p.target ? d.value / p.target : 0,
            t.good, t.dark ? '#232a3d' : '#eef1f7', 5);
    ry += 44;

    ctx.fillStyle = t.ink2; ctx.font = '700 11.5px ' + FONT;
    ctx.fillText('这一代的情况', rx, ry);
    ry += 18;
    ctx.fillStyle = t.ink3; ctx.font = '12px ' + FONT;
    ry += wrapText(ctx, '带上了 ' + d.picked.length + ' 件，' +
      '留下了 ' + d.dropped.length + ' 件。', rx, ry, rw, 17) * 17;
    if (p.target) {
      var gap = p.target - d.value;
      ctx.fillStyle = gap <= 0 ? t.good : t.ink3;
      ctx.font = '12px ' + FONT;
      ry += wrapText(ctx, gap <= 0 ? '已经达到已知最优。'
        : '离已知最优还差 ' + gap + ' 分。', rx, ry, rw, 17) * 17;
    }
    ry += 8;
    ctx.fillStyle = t.ink2; ctx.font = '700 11.5px ' + FONT;
    ctx.fillText('留在营地的装备', rx, ry);
    ry += 18;
    ctx.fillStyle = t.ink3; ctx.font = '11px ' + FONT;
    wrapText(ctx, d.dropped.join('、') || '（全带上了）', rx, ry, rw, 15);

    legend(ctx, c, t, [
      { tone: 'blue', label: '这次带上了（基因位 = 1）' },
      { tone: 'muted', label: '留在营地（基因位 = 0）' },
      { tone: 'bad', label: '超出的上限' }
    ], '清单里每一行就是基因里的一位');
  }

  /* ============================================================
     ③ 环球旅行 —— 世界地图上的旅行商
     ------------------------------------------------------------
     投影用 Miller（就是墙上那张世界地图的样子）。
     底图 worldmap.js 是 Natural Earth 110m 抽稀后的陆地轮廓，
     只当背景用，不是精确地图。
     ============================================================ */

  /** Miller 投影的纵坐标 */
  function millerY(lat) {
    var phi = Math.max(-89.9, Math.min(89.9, lat)) * Math.PI / 180;
    return 1.25 * Math.log(Math.tan(Math.PI / 4 + 0.4 * phi));
  }

  /** 底图预处理：在跨 180° 经线的地方把环切开，免得填出一大片错东西 */
  var LAND = null;
  function land() {
    if (LAND) return LAND;
    var out = [];
    if (RAW_LAND) {
      RAW_LAND.forEach(function (ring) {
        var cur = [];
        for (var i = 0; i < ring.length; i++) {
          var pt = ring[i];
          if (cur.length) {
            var prev = cur[cur.length - 1];
            if (Math.abs(pt[0] - prev[0]) > 180) {
              if (cur.length >= 3) out.push(cur);
              cur = [];
            }
          }
          cur.push(pt);
        }
        if (cur.length >= 3) out.push(cur);
      });
    }
    LAND = out;
    return out;
  }

  /** 画一条「地理上正确」的线段：跨 180° 时从地图边缘绕出去再绕回来 */
  function geoLine(ctx, X, Y, lonA, latA, lonB, latB, samples) {
    var lon2 = lonB;
    if (lon2 - lonA > 180) lon2 -= 360;
    else if (lon2 - lonA < -180) lon2 += 360;
    var n = samples || 24;
    var mapW = X(180) - X(-180);
    var pen = false, prevX = 0;
    ctx.beginPath();
    for (var i = 0; i <= n; i++) {
      var tt = i / n;
      var lon = lonA + (lon2 - lonA) * tt;
      var lat = latA + (latB - latA) * tt;
      var wrapped = ((lon + 180) % 360 + 360) % 360 - 180;
      var x = X(wrapped), y = Y(lat);
      if (!pen) { ctx.moveTo(x, y); pen = true; }
      else if (Math.abs(x - prevX) > mapW * 0.5) { ctx.moveTo(x, y); }
      else { ctx.lineTo(x, y); }
      prevX = x;
    }
    ctx.stroke();
  }

  function drawTsp(ctx, c, p, pop, t) {
    var cities = p.cities || [];
    if (!cities.length) { emptyMessage(ctx, c, t, '这份日志里没有城市坐标'); return; }
    var best = findBest(pop);
    var len = tourLength(cities, best.genes);
    var baseline = 17757, randomAvg = 348003;
    /* 兼容旧的「中国省会」数据（目标值不同） */
    if (p.target !== null && p.target < 0 && Math.abs(p.target) > 1000) baseline = -p.target;

    var lenMin = Infinity, lenMax = -Infinity;
    for (var q = 0; q < pop.length; q++) {
      var L2 = tourLength(cities, pop[q].genes);
      if (isFinite(L2)) { lenMin = Math.min(lenMin, L2); lenMax = Math.max(lenMax, L2); }
    }

    var diff = baseline - len;
    head(ctx, c, t,
      '环球旅行：走遍 ' + cities.length + ' 个国家的城市，最后回到出发的那一座',
      '当前最短路线 ' + fmtNum(len) + ' 公里' +
      (isFinite(len) ? '　｜　比最近邻贪心（' + fmtNum(baseline) + ' km）' +
        (diff >= 0 ? '短 ' + fmtNum(diff) : '还长 ' + fmtNum(-diff)) +
        '，比随机乱排（约 ' + fmtNum(randomAvg) + ' km）短 ' + fmtNum(randomAvg - len) : '') +
      ' 公里');

    var rightW = Math.max(230, Math.min(340, c.w * 0.25));
    var padL = 16, padT = HEADER + 6, padB = LEGEND + 12;
    var W = c.w - padL - rightW - 40;
    var H = c.h - padT - padB;
    if (W < 80 || H < 60) { emptyMessage(ctx, c, t, '画布太小'); return; }

    /* ---- 投影：经度 -180..180，纬度 -60..80 ---- */
    var LAT_TOP = 80, LAT_BOT = -60;
    var yTop = millerY(LAT_TOP), yBot = millerY(LAT_BOT);
    /* ★ 单位要统一：millerY 用的是「弧度」，所以经度方向的总宽度也是 2π。
       之前这里写成 360（度），结果把地图压成了一条 10 像素高的横线。 */
    var XRANGE = 2 * Math.PI;
    var scale = Math.min(W / XRANGE, H / (yTop - yBot));
    var mapW = XRANGE * scale, mapH = (yTop - yBot) * scale;
    var ox = padL + (W - mapW) / 2, oy = padT + (H - mapH) / 2;
    var X = function (lon) { return ox + (lon + 180) / 360 * XRANGE * scale; };
    var Y = function (lat) { return oy + (yTop - millerY(lat)) / (yTop - yBot) * mapH; };

    /* 海洋底色 */
    ctx.fillStyle = t.dark ? 'rgba(90,130,200,0.07)' : 'rgba(90,130,200,0.06)';
    ctx.fillRect(ox, oy, mapW, mapH);

    /* 陆地 */
    ctx.save();
    ctx.beginPath(); ctx.rect(ox, oy, mapW, mapH); ctx.clip();
    land().forEach(function (ring) {
      ctx.beginPath();
      for (var i = 0; i < ring.length; i++) {
        var px = X(ring[i][0]), py = Y(ring[i][1]);
        if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fillStyle = t.dark ? 'rgba(140,160,200,0.13)' : 'rgba(120,140,180,0.12)';
      ctx.fill();
      ctx.strokeStyle = t.dark ? 'rgba(150,170,210,0.35)' : 'rgba(110,130,170,0.35)';
      ctx.lineWidth = 0.8;
      ctx.stroke();
    });
    ctx.restore();

    /* 经纬网 + 赤道 */
    ctx.save();
    ctx.beginPath(); ctx.rect(ox, oy, mapW, mapH); ctx.clip();
    ctx.strokeStyle = t.line2; ctx.lineWidth = 1;
    ctx.font = '9.5px ' + MONO;
    ctx.fillStyle = t.ink4;
    for (var lon = -180; lon <= 180; lon += 30) {
      var gx = X(lon);
      ctx.beginPath(); ctx.moveTo(gx, oy); ctx.lineTo(gx, oy + mapH); ctx.stroke();
      if (lon % 60 === 0) {
        ctx.textAlign = 'center'; ctx.textBaseline = 'top';
        ctx.fillText(lon + '°', gx, oy + mapH + 3);
      }
    }
    for (var lat = -60; lat <= 80; lat += 20) {
      var gy = Y(lat);
      ctx.beginPath(); ctx.moveTo(ox, gy); ctx.lineTo(ox + mapW, gy); ctx.stroke();
      ctx.textAlign = 'left'; ctx.textBaseline = 'bottom';
      ctx.fillText(lat + '°', ox + 3, gy - 1);
    }
    ctx.restore();

    /* 赤道单独画粗一点 */
    dashed(ctx, ox, Y(0), ox + mapW, Y(0), t.dark ? 'rgba(200,210,235,0.5)' : 'rgba(90,110,150,0.45)', [7, 5]);
    ctx.fillStyle = t.ink4; ctx.font = '9.5px ' + FONT;
    ctx.textAlign = 'right'; ctx.textBaseline = 'bottom';
    ctx.fillText('赤道', ox + mapW - 3, Y(0) - 2);

    /* 种群里的其它路线 */
    ctx.save();
    ctx.beginPath(); ctx.rect(ox, oy, mapW, mapH); ctx.clip();
    ctx.lineWidth = 0.9;
    ctx.strokeStyle = t.dark ? 'rgba(120,132,168,0.16)' : 'rgba(96,110,150,0.16)';
    var sample = Math.min(pop.length, 12);
    for (var s2 = 0; s2 < sample; s2++) {
      var ind = pop[s2];
      if (ind === best) continue;
      for (var k = 0; k < ind.genes.length; k++) {
        var a2 = cities[ind.genes[k]], b2 = cities[ind.genes[(k + 1) % ind.genes.length]];
        if (!a2 || !b2) continue;
        geoLine(ctx, X, Y, a2.lon, a2.lat, b2.lon, b2.lat, 12);
      }
    }

    /* 最优路线 */
    ctx.strokeStyle = t.blue; ctx.lineWidth = 2.2; ctx.lineJoin = 'round';
    for (var k2 = 0; k2 < best.genes.length; k2++) {
      var a3 = cities[best.genes[k2]], b3 = cities[best.genes[(k2 + 1) % best.genes.length]];
      if (!a3 || !b3) continue;
      geoLine(ctx, X, Y, a3.lon, a3.lat, b3.lon, b3.lat, 24);
    }
    ctx.restore();

    /* 城市点 */
    cities.forEach(function (ct, i) {
      var onPath = best.genes.indexOf(i);
      if (onPath < 0) return;
      var px = X(ct.lon), py = Y(ct.lat);
      var first = onPath === 0;
      ctx.fillStyle = first ? t.good : t.blue;
      ctx.beginPath(); ctx.arc(px, py, first ? 5 : 3.2, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = t.bg; ctx.lineWidth = 1.2; ctx.stroke();
      if (first) {
        ctx.strokeStyle = t.good; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.arc(px, py, 10, 0, Math.PI * 2); ctx.stroke();
      }
    });

    /* 城市名 */
    cities.forEach(function (ct, i) {
      var onPath = best.genes.indexOf(i);
      if (onPath < 0) return;
      var px = X(ct.lon), py = Y(ct.lat);
      var toLeft = px > ox + mapW - 58;
      ctx.textAlign = toLeft ? 'right' : 'left';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = onPath === 0 ? t.good : t.ink2;
      ctx.font = (onPath === 0 ? '700 ' : '') + '9.5px ' + FONT;
      ctx.fillText(ct.name, px + (toLeft ? -7 : 7), py);
    });

    /* ---------------- 右侧面板 ---------------- */
    var rx = ox + mapW + 30;
    var rw = c.w - rx - 18;
    if (rw < 140) { rx = padL + W + 30; rw = c.w - rx - 18; }
    var ry = HEADER + 6;

    ctx.textAlign = 'left'; ctx.textBaseline = 'top';
    ctx.fillStyle = t.ink4; ctx.font = '11.5px ' + FONT;
    ctx.fillText('当前最短路线总里程', rx, ry);
    ctx.fillStyle = t.ink; ctx.font = '700 21px ' + MONO;
    var lenText = fmtNum(len);
    ctx.fillText(lenText, rx, ry + 15);
    ctx.fillStyle = t.ink4; ctx.font = '11.5px ' + FONT;
    ctx.fillText('公里（≈ 绕地球 ' + (len / 40075).toFixed(1) + ' 圈）',
                 rx, ry + 42);

    ry += 66;
    ctx.fillStyle = t.ink2; ctx.font = '700 11.5px ' + FONT;
    ctx.fillText('和两个参照比', rx, ry);
    ctx.fillStyle = t.ink4; ctx.font = '11px ' + FONT;
    ctx.textAlign = 'right';
    ctx.fillText('贪心 ' + fmtNum(baseline) + ' ｜ 随机 ' + fmtNum(randomAvg), rx + rw, ry);
    ctx.textAlign = 'left';
    var spanMax = randomAvg * 1.12;
    /* 整条代表 0 到 spanMax，所以填充长度和下面两条虚线是同一把尺子 */
    barFrac(ctx, rx, ry + 17, rw, 10, len / spanMax, diff >= 0 ? t.good : t.blue,
            t.dark ? '#232a3d' : '#eef1f7', 5);
    var bx1 = rx + rw * (baseline / spanMax);
    dashed(ctx, bx1, ry + 13, bx1, ry + 32, t.bad);
    ctx.fillStyle = t.bad; ctx.font = '10px ' + MONO;
    ctx.textAlign = 'right'; ctx.textBaseline = 'top';
    ctx.fillText('贪心', bx1 - 3, ry + 33);
    var bx2 = rx + rw * (randomAvg / spanMax);
    dashed(ctx, bx2, ry + 13, bx2, ry + 32, t.ink4);
    ctx.textAlign = 'right';
    ctx.fillText('随机', bx2 - 3, ry + 33);
    ctx.textAlign = 'left';

    ry += 62;
    ctx.fillStyle = t.ink2; ctx.font = '700 11.5px ' + FONT;
    ctx.fillText('种群里的路线长度', rx, ry);
    ctx.fillStyle = t.ink4; ctx.font = '11px ' + MONO;
    ctx.textAlign = 'right';
    ctx.fillText(fmtNum(lenMin) + ' ~ ' + fmtNum(lenMax), rx + rw, ry);
    ctx.textAlign = 'left';
    var span2 = Math.max(1, lenMax - lenMin);
    ctx.fillStyle = t.blue; ctx.globalAlpha = 0.28;
    Charts.roundRect(ctx, rx, ry + 17, rw, 10, 5); ctx.fill();
    ctx.globalAlpha = 1;
    var bx3 = rx + rw * Math.max(0, Math.min(1, (len - lenMin) / span2));
    ctx.fillStyle = t.good;
    ctx.beginPath(); ctx.arc(bx3, ry + 22, 5, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.5; ctx.stroke();

    ry += 44;
    ctx.fillStyle = t.ink2; ctx.font = '700 11.5px ' + FONT;
    ctx.fillText('路线顺序（' + best.genes.length + ' 站）', rx, ry);
    ry += 17;
    ctx.fillStyle = t.ink3; ctx.font = '11px ' + FONT;
    var order = best.genes.map(function (g, i) {
      var ct = cities[g];
      return (i + 1) + '.' + ct.name + (ct.country ? '（' + ct.country + '）' : '');
    });
    var orderText = order.join(' → ') + ' → 回到 ' + cities[best.genes[0]].name;
    var maxLines = Math.max(1, Math.floor((c.h - LEGEND - ry - 8) / 15));
    var lines = wrapLines(ctx, orderText, rw);
    if (lines.length > maxLines) {
      lines[maxLines - 1] = lines[maxLines - 1].slice(0, -1) + '…';
      lines = lines.slice(0, maxLines);
    }
    lines.forEach(function (line, i) { ctx.fillText(line, rx, ry + i * 15); });

    legend(ctx, c, t, [
      { tone: 'blue', label: '当前最短路线' },
      { tone: 'line', label: '种群里的其它路线' },
      { tone: 'good', label: '出发城市（绿圈）' },
      { tone: 'bad', label: '贪心基线' }
    ], 'Miller 投影 · 底图 Natural Earth（示意，非精确地图）');
  }

  function tourLength(cities, genes) {
    var L = 0;
    for (var k = 0; k < genes.length; k++) {
      var a = cities[genes[k]], b = cities[genes[(k + 1) % genes.length]];
      if (!a || !b) return NaN;
      if (a.lon !== undefined) {
        var rad = Math.PI / 180;
        var dLat = (b.lat - a.lat) * rad, dLon = (b.lon - a.lon) * rad;
        var h = Math.sin(dLat / 2) * Math.sin(dLat / 2) +
                Math.cos(a.lat * rad) * Math.cos(b.lat * rad) *
                Math.sin(dLon / 2) * Math.sin(dLon / 2);
        L += 2 * 6371.0 * Math.asin(Math.min(1, Math.sqrt(h)));
      } else {
        var dx = a.x - b.x, dy = a.y - b.y;
        L += Math.sqrt(dx * dx + dy * dy);
      }
    }
    return L;
  }

  /* ============================================================
     ④ 函数极值
     ============================================================ */

  function drawFunc(ctx, c, p, pop, t) {
    var b = p.bounds || [-1, 2];
    var lo = 0, hi = 4;
    var padL = 54, padR = 20;
    var padT = HEADER + 10;
    var rugH = 26;
    var padB = LEGEND + rugH + 26;
    var W = c.w - padL - padR;
    var H = c.h - padT - padB;
    if (W < 40 || H < 40) { emptyMessage(ctx, c, t, '画布太小'); return; }

    var best = findBest(pop);
    head(ctx, c, t,
      '求 f(x) = x·sin(10πx) + 2 在 x ∈ [' + b[0] + ', ' + b[1] + '] 上的最大值',
      '当前最优：x = ' + fmtNum(best.genes[0], 6) + '，f(x) = ' + fmtNum(best.fitness, 6) +
      (p.target !== null ? '　｜　已知全局最优 ' + fmtNum(p.target, 6) : ''));

    var X = function (x) { return padL + (x - b[0]) / (b[1] - b[0]) * W; };
    var Y = function (y) { return padT + H - (y - lo) / (hi - lo) * H; };

    ctx.save();
    ctx.beginPath(); ctx.rect(padL, padT, W, H); ctx.clip();

    ctx.strokeStyle = t.line2; ctx.lineWidth = 1;
    for (var gx = -1; gx <= 2.0001; gx += 0.5) {
      ctx.beginPath(); ctx.moveTo(X(gx), padT); ctx.lineTo(X(gx), padT + H); ctx.stroke();
    }
    for (var gy = 0; gy <= 4.0001; gy += 1) {
      ctx.beginPath(); ctx.moveTo(padL, Y(gy)); ctx.lineTo(padL + W, Y(gy)); ctx.stroke();
    }

    var localMax = [];
    var N = 900, prevY = null, prev2Y = null, prevX = 0, prev2X = 0;
    for (var i = 0; i <= N; i++) {
      var x = b[0] + (b[1] - b[0]) * i / N;
      var y = funcValue(x);
      if (prevY !== null && prev2Y !== null && prevY > prev2Y && prevY > y) {
        if (!localMax.length || prev2X - localMax[localMax.length - 1][0] > 0.02) {
          localMax.push([prev2X, prevY]);
        }
      }
      prev2Y = prevY; prev2X = prevX;
      prevY = y; prevX = x;
    }

    var pts = p.curve ? p.curve(900) : defaultCurve(900);
    ctx.strokeStyle = t.ink4; ctx.lineWidth = 2.2; ctx.lineJoin = 'round';
    ctx.beginPath();
    pts.forEach(function (pt, k) {
      var px = X(pt[0]), py = Y(pt[1]);
      if (k === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    });
    ctx.stroke();

    localMax.forEach(function (m) {
      var px = X(m[0]), py = Y(m[1]);
      ctx.fillStyle = t.warn;
      ctx.beginPath();
      ctx.moveTo(px, py + 9); ctx.lineTo(px - 4.5, py + 17); ctx.lineTo(px + 4.5, py + 17);
      ctx.closePath(); ctx.fill();
    });

    if (p.target !== null && p.target !== undefined) {
      var px2 = X(1.850547), py2 = Y(p.target);
      ctx.fillStyle = t.good;
      star(ctx, px2, py2, 7); ctx.fill();
      ctx.font = '700 10.5px ' + FONT;
      ctx.textAlign = 'right'; ctx.textBaseline = 'bottom';
      ctx.fillText('★ 全局最优', px2 - 9, py2 - 2);
    }

    pop.forEach(function (ind, k) {
      var yv = ind.fitness;
      if (!isFinite(yv)) return;
      var jitter = ((k * 2654435761) % 1000) / 1000 - 0.5;
      ctx.fillStyle = 'rgba(77,107,254,0.42)';
      ctx.beginPath();
      ctx.arc(X(ind.genes[0]), Y(Math.max(lo, Math.min(hi, yv))) + jitter * 16, 3.2, 0, Math.PI * 2);
      ctx.fill();
    });

    if (isFinite(best.fitness)) {
      var bx = X(best.genes[0]), by = Y(Math.max(lo, Math.min(hi, best.fitness)));
      ctx.fillStyle = t.good;
      ctx.beginPath(); ctx.arc(bx, by, 6.5, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#fff'; ctx.lineWidth = 2; ctx.stroke();
    }
    ctx.restore();

    ctx.strokeStyle = t.line; ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(padL + 0.5, padT); ctx.lineTo(padL + 0.5, padT + H); ctx.lineTo(padL + W, padT + H);
    ctx.stroke();
    ctx.fillStyle = t.ink4; ctx.font = '10.5px ' + FONT;
    ctx.textAlign = 'center'; ctx.textBaseline = 'top';
    for (var tx2 = -1; tx2 <= 2.0001; tx2 += 0.5) ctx.fillText(tx2.toFixed(1), X(tx2), padT + H + 5);
    ctx.textAlign = 'right'; ctx.textBaseline = 'middle';
    for (var ty = 0; ty <= 4.0001; ty += 1) ctx.fillText(ty.toFixed(0), padL - 7, Y(ty));
    ctx.save();
    ctx.translate(13, padT + H / 2); ctx.rotate(-Math.PI / 2);
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillStyle = t.ink4; ctx.font = '10.5px ' + FONT;
    ctx.fillText('f(x)', 0, 0);
    ctx.restore();

    var rugY = c.h - LEGEND - 8;
    ctx.fillStyle = t.ink4;
    ctx.font = '10.5px ' + FONT;
    ctx.textAlign = 'left'; ctx.textBaseline = 'bottom';
    ctx.fillText('↓ 种群沿 x 的分布：竖线越密，说明越多个体挤在这个 x 附近', padL, rugY - 4);

    ctx.fillStyle = t.dark ? 'rgba(255,255,255,0.035)' : 'rgba(16,21,39,0.035)';
    ctx.fillRect(padL, rugY, W, 14);
    pop.forEach(function (ind) {
      if (!isFinite(ind.genes[0])) return;
      ctx.strokeStyle = 'rgba(77,107,254,0.75)';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(X(ind.genes[0]), rugY + 1);
      ctx.lineTo(X(ind.genes[0]), rugY + 13);
      ctx.stroke();
    });
    ctx.strokeStyle = t.line;
    ctx.beginPath(); ctx.moveTo(padL, rugY + 14.5); ctx.lineTo(padL + W, rugY + 14.5); ctx.stroke();

    legend(ctx, c, t, [
      { tone: 'muted', label: '目标函数' },
      { tone: 'blue', label: '种群个体' },
      { tone: 'good', label: '当前最优 / 全局最优 ★' },
      { tone: 'warn', label: '局部山峰（陷阱）' }
    ], '局部山峰共 ' + localMax.length + ' 个');
  }

  function star(ctx, cx, cy, r) {
    ctx.beginPath();
    for (var i = 0; i < 10; i++) {
      var ang = -Math.PI / 2 + i * Math.PI / 5;
      var rad = i % 2 === 0 ? r : r * 0.45;
      var x = cx + Math.cos(ang) * rad;
      var y = cy + Math.sin(ang) * rad;
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.closePath();
  }

  function defaultCurve(n) {
    var lo = -1, hi = 2, pts = [];
    for (var i = 0; i <= n; i++) {
      var x = lo + (hi - lo) * i / n;
      pts.push([x, funcValue(x)]);
    }
    return pts;
  }

  /* ============================================================
     对外入口
     ============================================================ */

  function view(canvas, problem, population, opts) {
    opts = opts || {};
    var p = normalizeProblem(problem);
    var c = Charts.fit(canvas);
    var ctx = c.ctx, t = c.t;

    if (!p || !population || !population.length) {
      emptyMessage(ctx, c, t, opts.emptyText);
      return null;
    }

    var pop = population;
    if (typeof population[0].genes === 'string') {
      pop = [];
      for (var i = 0; i < population.length; i++) {
        pop.push({
          genes: normalizeGenes(p.kind, population[i].genes),
          fitness: population[i].fitness
        });
      }
    }

    if (p.id === 'onemax' || (p.kind === 'binary' && !p.items)) drawBits(ctx, c, p, pop, t);
    else if (p.id === 'func' || p.kind === 'real') drawFunc(ctx, c, p, pop, t);
    else if (p.kind === 'binary' && p.items) drawKnapsack(ctx, c, p, pop, t);
    else if (p.kind === 'permutation') drawTsp(ctx, c, p, pop, t);
    else drawBits(ctx, c, p, pop, t);

    return metrics(p, pop);
  }

  function metrics(p, pop) {
    var best = -Infinity, sum = 0, count = 0;
    for (var i = 0; i < pop.length; i++) {
      var f = pop[i].fitness;
      if (f > best) best = f;
      if (isFinite(f)) { sum += f; count++; }
    }
    return {
      best: best, mean: count ? sum / count : 0, size: pop.length,
      bestIndividual: pop.length ? findBest(pop) : null
    };
  }

  /* ============================================================
     问题说明卡：场景 → 事实 → 怎么看图 → 术语
     ============================================================ */

  var COMMON_GLOSSARY = [
    ['个体', '一个候选答案。比如「带哪些装备」的某一种选法'],
    ['种群', '一大堆候选答案。算法同时养着一群，让好的多繁殖、差的被淘汰'],
    ['基因', '答案里可以改动的每一个小格子。比如「第 3 件装备带不带」'],
    ['适应度', '这个答案有多好，一个分数，越大越好'],
    ['一代', '算法做一轮「淘汰 + 繁殖」，产生一个新的种群'],
    ['交叉', '把两个答案各取一半拼起来，产生新答案'],
    ['变异', '随机改动答案里的一小部分']
  ];

  function info(problem) {
    var p = normalizeProblem(problem);
    if (!p) return null;
    var kindText = {
      binary: '二进制（一串 0/1）',
      real: '实数（一个浮点数）',
      permutation: '排列（一串城市编号，每个只出现一次）'
    }[p.kind] || p.kind;

    if (p.id === 'onemax' || (p.kind === 'binary' && !p.items)) {
      return {
        name: p.name + '（热身题）',
        story: '想象一排 ' + p.geneLength + ' 个开关，每个开关要么是 0、要么是 1，' +
               '目标是把它们**全部拨成 1**。每拨对一个得 1 分，满分 ' + p.geneLength + ' 分。' +
               '这道题简单到一眼就能看出答案，所以它是最好的「教学跑道」——' +
               '你可以专心看曲线怎么爬、种群怎么从「五花八门」变成「一模一样」。',
        rows: [
          ['编码', kindText + '，一共 ' + p.geneLength + ' 个基因'],
          ['适应度', '串里 1 的个数（0 到 ' + p.geneLength + ' 分）'],
          ['目标', p.targetLabel || ('理论最优 ' + p.geneLength + ' 分')]
        ],
        howto: '<b>最上面那条大格子</b>是当前最好的那个答案（蓝色 = 1，灰色 = 0，格子里写着 0/1）。' +
               '<b>中间一大块</b>是整个种群：每一行是一个候选答案，按好坏从上往下排。' +
               '如果所有行看起来几乎一样，说明大家已经想不出新点子了（术语叫「多样性耗尽」）。' +
               '<b>最下面</b>是分数的分布：柱子都挤在右边，说明大家都考得不错。',
        glossary: COMMON_GLOSSARY,
        legend: [
          { tone: 'blue', text: '基因 = 1（对）' },
          { tone: 'line', text: '基因 = 0（还差）' },
          { tone: 'good', text: '最好那一档' }
        ]
      };
    }

    if (p.id === 'func' || p.kind === 'real') {
      return {
        name: p.name,
        story: '要在一段区间上找一条曲线的最高点：f(x) = x·sin(10πx) + 2，x 在 −1 到 2 之间。' +
               '这条曲线有一大堆高度差不多的小山峰（一共十几个），所以「一步步往上爬」很容易' +
               '停在其中一座上，就以为到顶了 —— 这正是我们想让你亲眼看见的现象。',
        rows: [
          ['编码', '实数，只有 1 个基因，就是 x'],
          ['适应度', 'f(x) 本身（越大越好）'],
          ['目标', p.targetLabel || '已知全局最优 3.850274']
        ],
        howto: '<b>灰线</b>是目标函数。<b>蓝点</b>是种群里的每一个候选 x —— 画在曲线上，' +
               '竖直方向做了抖动免得重叠。<b>绿点</b>是当前最好的那个。<b>★</b> 是已知的真正最高点。' +
               '<b>黄色小三角</b>标出了所有「小山峰」（局部最优），也就是容易卡住的地方。' +
               '最下面那条<b>地毯图</b>是种群在 x 轴上的分布：竖线挤在哪里，说明大家都聚在那里。',
        glossary: COMMON_GLOSSARY.concat([
          ['局部最优', '附近最高的点，但不是全局最高的 —— 爬到这儿就以为到顶了'],
          ['早熟收敛', '算法太早聚到一起，之后再也跳不出来']
        ]),
        legend: [
          { tone: 'muted', text: '目标函数' },
          { tone: 'blue', text: '种群个体' },
          { tone: 'good', text: '当前最优 / 全局最优' },
          { tone: 'warn', text: '局部山峰（陷阱）' }
        ]
      };
    }

    if (p.kind === 'binary' && p.items) {
      var WL = p.weightLimit || 12, VL = p.volumeLimit || 35;
      return {
        name: p.name + '（0/1 背包问题）',
        story: '周末去徒步露营，装备摊了一地：帐篷、睡袋、防潮垫、急救包……一共 ' + p.items.length + ' 件。' +
               '但你的背包<b>同时</b>限重 ' + WL + ' kg、限体积 ' + VL + ' L —— 太重了背不动，' +
               '太占地方了塞不下。每件装备有一个「价值分」（满分 10 分，表示这次行程它有多重要）。' +
               '问题就是：<b>带哪几件，才能让总价值分最高，同时又不超重、不超体积？</b> ' +
               '因为每件装备只有「带」和「不带」两种选择，所以这叫「0/1 背包问题」——' +
               '计算机科学里最经典的难题之一。',
        rows: [
          ['编码', kindText + '，' + p.geneLength + ' 个基因（第 i 位 = 带不带第 i 件装备）'],
          ['适应度', '不超标时 = 总价值分；超标时按超出量扣分，超得越多扣得越狠'],
          ['两个约束', '重量 ≤ ' + WL + ' kg　并且　体积 ≤ ' + VL + ' L（缺一不可）'],
          ['目标', p.targetLabel || '动态规划最优 103 分']
        ],
        howto: '这张图把<b>基因</b>直接摊开给你看：<b>清单里的每一行就是基因里的一位</b>。' +
               '左边一列 <code>#0 ~ #19</code> 是基因位的编号，第二列那个圆圈就是这一位当前的值 —— ' +
               '<b>蓝色实心 = 1（带上）</b>，<b>灰色空心 = 0（留在营地）</b>，整行也会跟着亮起来或灰下去。' +
               '每行还写着这件装备的重量、体积、价值分，行底那条小横条的长度就是价值分的高低。' +
               '清单按价值分从高到低排，所以「该带什么」一眼就能看出优先级。' +
               '<b>最下面两条彩色分解条</b>是整包合计：每一小段是一种带上的装备，红色竖线是上限 —— ' +
               '彩色段总长度贴到红线，就说明那个限制快用满了。' +
               '右边是三个总进度条和一份「哪些留在了营地」的清单。',
        glossary: COMMON_GLOSSARY.concat([
          ['约束', '必须满足的条件。这里有两个：重量上限和体积上限'],
          ['惩罚项', '违规时从分数里扣掉的分。关键是「违规越狠扣得越多」，' +
                     '这样算法才知道要往回走'],
          ['动态规划', '一种能算出这道题真正最优解的经典算法，答案是 103 分']
        ]),
        legend: [
          { tone: 'blue', text: '带上了（基因位 = 1）' },
          { tone: 'muted', text: '留在营地（基因位 = 0）' },
          { tone: 'bad', text: '超出的上限' }
        ]
      };
    }

    if (p.kind === 'permutation') {
      var n = p.cities ? p.cities.length : p.geneLength;
      return {
        name: p.name + '（旅行商问题）',
        story: '假设你要环球旅行，走遍 ' + n + ' 个国家的首都或主要城市，每个城市只去一次，' +
               '最后回到出发的那一座。城市之间的里程按真实经纬度用大圆公式算成公里数。' +
               '问题就是：<b>怎么安排顺序，总里程最短？</b> ' +
               'n 个城市一共有 (n−1)!/2 种走法，' + n + ' 个城市的走法数量是 10⁴⁶ 量级 —— ' +
               '哪怕一台电脑一秒试十亿种，也要算到宇宙毁灭都算不完，' +
               '所以只能「想办法找一条足够好的」。这就是旅行商问题，也是遗传算法最经典的练兵场。',
        rows: [
          ['编码', kindText + '，' + p.geneLength + ' 个基因（就是访问顺序）'],
          ['适应度', '负的总里程（本课程统一「越大越好」，所以里程要取负号）'],
          ['里程怎么算', '两城之间按经纬度算大圆距离（公里），最后一段回到出发城市'],
          ['参照', '最近邻贪心 ≈ 90 938 公里；随便乱排 ≈ 348 003 公里；' +
                   '绕地球赤道一圈 ≈ 40 075 公里']
        ],
        howto: '<b>地图上每个圆点是一座城市</b>，旁边写着名字，绿色圆圈是出发城市。' +
               '<b>粗蓝线</b>是当前最短的那条路线。' +
               '<b>淡灰线</b>是种群里的其它路线 —— 它们各走各的，这就是「种群」最直观的样子。' +
               '右边第一行是当前总里程（还换算成「绕地球几圈」）；下面那条进度条把当前里程和' +
               '<b>贪心基线</b>、<b>随机乱排</b>放在同一把尺子上；再下面是种群内部里程的范围；' +
               '最后是<b>完整的路线顺序</b>，可以直接照着念出来。',
        glossary: COMMON_GLOSSARY.concat([
          ['排列编码', '基因就是一串城市编号，每个编号只能出现一次'],
          ['贪心算法', '每一步都去「最近的没去过的城市」。又快又简单，但经常不是最优'],
          ['大圆距离', '球面上两点之间的最短距离，比在地图上量直线准确得多'],
          ['组合爆炸', '可选方案的数量随规模指数级增长，很快就多到不可能一个个试']
        ]),
        legend: [
          { tone: 'blue', text: '当前最短路线' },
          { tone: 'line', text: '种群里的其它路线' },
          { tone: 'good', text: '出发城市' },
          { tone: 'bad', text: '贪心基线' }
        ]
      };
    }

    return {
      name: p.name, story: p.tagline || '',
      rows: [['编码', kindText], ['基因数', String(p.geneLength)]],
      howto: '', glossary: COMMON_GLOSSARY, legend: []
    };
  }

  function infoHTML(problem, guide) {
    var d = info(problem);
    if (!d) return '';
    var esc = function (s) {
      return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    };
    /* story / howto 里允许用 <b>，其余字段全部转义 */
    function rich(s) {
      return esc(s).replace(/&lt;b&gt;/g, '<b>').replace(/&lt;\/b&gt;/g, '</b>');
    }
    var h = '';
    if (guide && guide.doc) {
      h += '<p class="doclink"><a href="' + esc(guide.doc) + '" target="_blank" rel="noopener">' +
           '← 回到文档：' + esc(guide.docLabel || '本章') + '</a>' +
           '<span>情景、建模、完整解析思路都在那里的正文里</span></p>';
    }
    h += '<h2>' + esc(d.name) + '</h2>';
    if (d.story) h += '<p class="story">' + rich(d.story) + '</p>';
    if (d.rows && d.rows.length) {
      h += '<div class="facts">';
      d.rows.forEach(function (r) {
        h += '<div class="fact"><b>' + esc(r[0]) + '</b><span>' + esc(r[1]) + '</span></div>';
      });
      h += '</div>';
    }
    if (d.howto) h += '<div class="howto"><b>这张图在画什么：</b>' + d.howto + '</div>';
    if (d.legend && d.legend.length) {
      h += '<div class="lgrow">';
      d.legend.forEach(function (l) {
        h += '<span class="lg lg-' + esc(l.tone) + '"><i></i>' + esc(l.text) + '</span>';
      });
      h += '</div>';
    }
    if (d.glossary && d.glossary.length) {
      h += '<details class="glossary"><summary>看不懂里面的词？点开术语表（' +
           d.glossary.length + ' 个）</summary><dl>';
      d.glossary.forEach(function (g) {
        h += '<dt>' + esc(g[0]) + '</dt><dd>' + esc(g[1]) + '</dd>';
      });
      h += '</dl></details>';
    }
    return h;
  }

  /* ============================================================
     「现在发生了什么」—— 用大白话描述当前这一代
     ============================================================ */

  function narrate(problem, population, generation) {
    var p = normalizeProblem(problem);
    if (!p || !population || !population.length) return '';
    var pop = [];
    for (var i = 0; i < population.length; i++) {
      pop.push({
        genes: normalizeGenes(p.kind, population[i].genes),
        fitness: population[i].fitness
      });
    }
    var best = findBest(pop);
    var g = (generation === undefined || generation === null) ? '现在' : ('第 ' + generation + ' 代');
    var out = [];

    if (p.id === 'onemax' || (p.kind === 'binary' && !p.items)) {
      var L = best.genes.length;
      var fixed = 0, ones = 0;
      for (var k = 0; k < L; k++) {
        var o = 0;
        for (var j = 0; j < pop.length; j++) if (pop[j].genes[k]) o++;
        if (o === pop.length || o === 0) fixed++;
        if (best.genes[k]) ones++;
      }
      var dv = bitDiversity(pop, L);
      out.push(g + '：最好的答案是 ' + ones + ' / ' + L + ' 位正确。');
      out.push('一共 ' + L + ' 个位置上，' + fixed + ' 个位置所有个体已经一致（定下来了），' +
               '另外 ' + (L - fixed) + ' 个位置大家还在各说各话 —— 算法正在这 ' +
               (L - fixed) + ' 个位置上试来试去。');
      out.push('种群多样性 ' + dv.toFixed(3) + '：' +
        (dv < 0.05 ? '已经很低，大家几乎一模一样，再想变好就很难了。'
          : dv < 0.2 ? '偏低，种群正在快速收敛。'
            : '还很高，种群很分散，算法还在到处探索。'));
      return out.join('');
    }

    if (p.id === 'func' || p.kind === 'real') {
      var xs = pop.map(function (d) { return d.genes[0]; });
      var lo = Math.min.apply(null, xs), hi = Math.max.apply(null, xs);
      var near = 0;
      if (p.target !== null && p.target !== undefined) {
        pop.forEach(function (d) { if (d.fitness >= p.target - 0.05) near++; });
      }
      out.push(g + '：种群现在散落在 x 从 ' + lo.toFixed(3) + ' 到 ' + hi.toFixed(3) + ' 这一段上。');
      out.push('最好的那个在 x = ' + best.genes[0].toFixed(6) + '，f(x) = ' +
               best.fitness.toFixed(6) + '。');
      out.push(near > 0
        ? '已经有 ' + near + ' 个个体爬到了真正的最高峰附近。'
        : '还没有个体爬到真正的最高峰附近 —— 大家可能正挤在某个小山峰上。');
      return out.join('');
    }

    if (p.kind === 'binary' && p.items) {
      var d = decodeGear(p, best.genes);
      var WL = p.weightLimit || 12, VL = p.volumeLimit || 35;
      out.push(g + '：目前最好的打包方案带了 ' + d.picked.length + ' 件装备：' +
               d.picked.join('、') + '。');
      out.push('总重 ' + d.weight.toFixed(1) + '/' + WL + ' kg，总体积 ' +
               d.volume.toFixed(1) + '/' + VL + ' L，总价值 ' + d.value + ' 分' +
               (p.target ? '（已知最优 ' + p.target + ' 分）' : '') + '。');
      if (d.dropped.length) {
        out.push('留在营地的是：' + d.dropped.join('、') + '。');
      }
      out.push(d.ok ? '这个方案没有超标。' : '⚠ 这个方案超标了，正在被惩罚项往回拉。');
      return out.join('');
    }

    if (p.kind === 'permutation') {
      var len = tourLength(p.cities, best.genes);
      var baseline = 90938, randomAvg = 348003;
      if (p.target !== null && p.target < 0 && Math.abs(p.target) > 1000) baseline = -p.target;
      var names = best.genes.map(function (gg) { return p.cities[gg] ? p.cities[gg].name : '?'; });
      out.push(g + '：目前最短的一条路线总共要走 ' + fmtNum(len) + ' 公里（约绕地球 ' +
               (len / 40075).toFixed(1) + ' 圈），' +
               '比「每次都去最近的城市」那种走法（' + fmtNum(baseline) + ' 公里）' +
               (len < baseline ? '还短 ' + fmtNum(baseline - len) : '还长 ' + fmtNum(len - baseline)) +
               ' 公里。');
      out.push('路线是：' + names.slice(0, 6).join(' → ') + ' → …（共 ' + names.length +
               ' 站）→ 回到 ' + names[0] + '。完整顺序在右边。');
      return out.join('');
    }
    return '';
  }

  return {
    view: view,
    info: info,
    infoHTML: infoHTML,
    narrate: narrate,
    metrics: metrics,
    normalizeProblem: normalizeProblem,
    normalizeGenes: normalizeGenes,
    normalizePopulation: normalizePopulation,
    funcValue: funcValue,
    tourLength: tourLength,
    millerY: millerY
  };
});
