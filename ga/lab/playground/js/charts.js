/* ============================================================
   charts.js —— 零依赖 canvas 绘图
   ------------------------------------------------------------
   不引任何图表库：这个实验室要能双击 index.html 离线打开，
   任何 CDN 都会让它在没网的时候变成白屏。

   提供三样东西：
     Charts.line(canvas, opts)   折线图（支持多条序列 + 参考线 + 图例）
     Charts.bars(canvas, opts)   柱状图
     Charts.hist(canvas, opts)   直方图

   颜色全部从 docs/playground 的 CSS 变量里读，因此明暗模式自动适配；
   切换主题时重新渲染一遍即可。
   ============================================================ */
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.Charts = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  /* 多序列配色：第一色是主色，后面依次是「对比跑」的颜色 */
  var PALETTE = ['#4d6bfe', '#e0663a', '#0f9a63', '#a44fd0', '#c9a227', '#2aa3b8', '#d0456a', '#6b7490'];

  var FONT = '12px -apple-system,BlinkMacSystemFont,"PingFang SC","Microsoft YaHei",sans-serif';
  var FONT_SM = '11px -apple-system,BlinkMacSystemFont,"PingFang SC","Microsoft YaHei",sans-serif';

  function cssVar(name, fallback) {
    try {
      var v = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
      return v || fallback;
    } catch (e) { return fallback; }
  }

  function theme() {
    return {
      ink: cssVar('--ink', '#101527'),
      ink2: cssVar('--ink-2', '#3c4560'),
      ink3: cssVar('--ink-3', '#6b7490'),
      ink4: cssVar('--ink-4', '#98a1b8'),
      line: cssVar('--line', '#e4e8f1'),
      line2: cssVar('--line-2', '#eef1f7'),
      bg: cssVar('--bg', '#fff'),
      bg2: cssVar('--bg-2', '#f7f9fd'),
      bg3: cssVar('--bg-3', '#f1f4fa'),
      blue: cssVar('--blue', '#4d6bfe'),
      blueSoft: cssVar('--blue-soft', '#eaefff'),
      good: cssVar('--good', '#0f7a50'),
      warn: cssVar('--warn', '#96600a'),
      bad: cssVar('--bad', '#b82741'),
      dark: document.documentElement.getAttribute('data-theme') === 'dark'
    };
  }

  /** 按 CSS 尺寸和设备像素比准备画布，返回 { ctx, w, h, t } */
  function fit(canvas) {
    var dpr = window.devicePixelRatio || 1;
    var w = canvas.clientWidth || 480;
    var h = canvas.clientHeight || 220;
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    var ctx = canvas.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    return { ctx: ctx, w: w, h: h, t: theme() };
  }

  /* 给坐标轴找一组「整齐」的刻度值 */
  function niceTicks(min, max, count) {
    if (!isFinite(min) || !isFinite(max)) return { min: 0, max: 1, ticks: [0, 1] };
    if (min === max) { min -= 0.5; max += 0.5; }
    var span = max - min;
    var raw = span / Math.max(1, count);
    var mag = Math.pow(10, Math.floor(Math.log(raw) / Math.LN10));
    var norm = raw / mag;
    var step = (norm <= 1 ? 1 : norm <= 2 ? 2 : norm <= 5 ? 5 : 10) * mag;
    var lo = Math.floor(min / step) * step;
    var hi = Math.ceil(max / step) * step;
    var ticks = [];
    for (var v = lo; v <= hi + step * 1e-6; v += step) ticks.push(Math.round(v / step) * step);
    return { min: lo, max: hi, ticks: ticks, step: step };
  }

  function fmt(v, step) {
    if (!isFinite(v)) return '—';
    var abs = Math.abs(v);
    if (abs !== 0 && (abs >= 1e5 || abs < 1e-3)) return v.toExponential(1);
    var dec = 0;
    if (step !== undefined) {
      dec = step >= 1 ? 0 : step >= 0.1 ? 1 : step >= 0.01 ? 2 : 3;
    } else {
      dec = abs >= 100 ? 0 : abs >= 10 ? 1 : 2;
    }
    return v.toFixed(dec);
  }

  function roundRect(ctx, x, y, w, h, r) {
    r = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  /* ---------------- 折线图 ---------------- */

  /**
   * @param {HTMLCanvasElement} canvas
   * @param {object} o
   *   series   [{ name, color, dash, width, points: [[x,y], ...] }]
   *   xLabel / yLabel          轴标题
   *   yMin / yMax / xMin / xMax  可选，不传就自动
   *   hLines   [{ y, label, color }]  水平参考线
   *   legend   true/false（>1 条序列时默认 true）
   */
  function line(canvas, o) {
    var c = fit(canvas), ctx = c.ctx, t = c.t;
    var padL = 52, padR = 12, padT = o.legend === false ? 12 : 26, padB = 32;
    var W = c.w - padL - padR, H = c.h - padT - padB;
    if (W <= 4 || H <= 4) return;

    var series = (o.series || []).filter(function (s) { return s.points && s.points.length; });
    if (!series.length) {
      ctx.fillStyle = t.ink4; ctx.font = FONT;
      ctx.textAlign = 'center';
      ctx.fillText('还没有数据', c.w / 2, c.h / 2);
      return;
    }

    var xMin = o.xMin, xMax = o.xMax, yMin = o.yMin, yMax = o.yMax;
    series.forEach(function (s) {
      s.points.forEach(function (p) {
        if (xMin === undefined || p[0] < xMin) xMin = p[0];
        if (xMax === undefined || p[0] > xMax) xMax = p[0];
        if (yMin === undefined || p[1] < yMin) yMin = p[1];
        if (yMax === undefined || p[1] > yMax) yMax = p[1];
      });
    });
    (o.hLines || []).forEach(function (hl) {
      if (yMin === undefined || hl.y < yMin) yMin = hl.y;
      if (yMax === undefined || hl.y > yMax) yMax = hl.y;
    });
    if (o.yMin !== undefined) yMin = o.yMin;
    if (o.yMax !== undefined) yMax = o.yMax;

    /* x 轴只有一个点（比如刚开跑的第 0 代）时，niceTicks 会给出 -0.5~0.5
       这种没有意义的范围。给一个像样的默认跨度。 */
    if (xMin === xMax) {
      if (xMin === 0) xMax = 1;
      else { var pad = Math.max(1, Math.abs(xMin) * 0.1); xMin -= pad; xMax += pad; }
    }
    var ys = niceTicks(yMin, yMax, 4);
    var xs = niceTicks(xMin, xMax, 5);
    var X = function (v) { return padL + (v - xs.min) / (xs.max - xs.min || 1) * W; };
    var Y = function (v) { return padT + H - (v - ys.min) / (ys.max - ys.min || 1) * H; };

    /* 网格 */
    ctx.strokeStyle = t.line2; ctx.lineWidth = 1;
    ctx.font = FONT_SM; ctx.fillStyle = t.ink4;
    ctx.textAlign = 'right'; ctx.textBaseline = 'middle';
    ys.ticks.forEach(function (v) {
      var y = Math.round(Y(v)) + 0.5;
      ctx.beginPath(); ctx.moveTo(padL, y); ctx.lineTo(padL + W, y); ctx.stroke();
      ctx.fillText(fmt(v, ys.step), padL - 7, y);
    });
    ctx.textAlign = 'center'; ctx.textBaseline = 'top';
    xs.ticks.forEach(function (v) {
      var x = Math.round(X(v)) + 0.5;
      if (x < padL - 2 || x > padL + W + 2) return;
      ctx.beginPath(); ctx.moveTo(x, padT); ctx.lineTo(x, padT + H); ctx.stroke();
      ctx.fillText(fmt(v, xs.step), x, padT + H + 7);
    });

    /* 参考线 */
    (o.hLines || []).forEach(function (hl) {
      ctx.save();
      ctx.strokeStyle = hl.color || t.ink4;
      ctx.setLineDash([5, 4]); ctx.lineWidth = 1.2;
      var y = Y(hl.y);
      ctx.beginPath(); ctx.moveTo(padL, y); ctx.lineTo(padL + W, y); ctx.stroke();
      ctx.restore();
      if (hl.label) {
        ctx.fillStyle = hl.color || t.ink4; ctx.font = FONT_SM;
        ctx.textAlign = 'left'; ctx.textBaseline = 'bottom';
        ctx.fillText(hl.label, padL + 4, Y(hl.y) - 2);
      }
    });

    /* 竖直参考线（回放时用来标出「现在播放到第几代」） */
    (o.vLines || []).forEach(function (vl) {
      if (vl.x < xs.min || vl.x > xs.max) return;
      ctx.save();
      ctx.strokeStyle = vl.color || t.ink4;
      ctx.setLineDash([3, 3]); ctx.lineWidth = 1.2;
      var x = Math.round(X(vl.x)) + 0.5;
      ctx.beginPath(); ctx.moveTo(x, padT); ctx.lineTo(x, padT + H); ctx.stroke();
      ctx.restore();
      if (vl.label) {
        ctx.fillStyle = vl.color || t.ink4; ctx.font = FONT_SM;
        ctx.textAlign = x > padL + W - 70 ? 'right' : 'left';
        ctx.textBaseline = 'top';
        ctx.fillText(vl.label, x + (x > padL + W - 70 ? -4 : 4), padT + 1);
      }
    });

    /* 折线 */
    ctx.save();
    ctx.beginPath(); ctx.rect(padL, padT - 2, W, H + 4); ctx.clip();
    series.forEach(function (s, si) {
      ctx.strokeStyle = s.color || PALETTE[si % PALETTE.length];
      ctx.lineWidth = s.width || 2;
      ctx.setLineDash(s.dash || []);
      ctx.lineJoin = 'round';
      ctx.beginPath();
      s.points.forEach(function (p, i) {
        var x = X(p[0]), y = Y(p[1]);
        if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      });
      ctx.stroke();
      ctx.setLineDash([]);
      /* 末点标记，方便看清「现在跑到哪了」 */
      var last = s.points[s.points.length - 1];
      ctx.fillStyle = s.color || PALETTE[si % PALETTE.length];
      ctx.beginPath(); ctx.arc(X(last[0]), Y(last[1]), 2.4, 0, Math.PI * 2); ctx.fill();
    });
    ctx.restore();

    /* 轴 */
    ctx.strokeStyle = t.line; ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(padL + 0.5, padT); ctx.lineTo(padL + 0.5, padT + H); ctx.lineTo(padL + W, padT + H);
    ctx.stroke();

    /* 轴标题 */
    ctx.fillStyle = t.ink3; ctx.font = FONT_SM;
    if (o.xLabel) { ctx.textAlign = 'right'; ctx.textBaseline = 'bottom'; ctx.fillText(o.xLabel, padL + W, c.h - 2); }
    if (o.yLabel) {
      ctx.save();
      ctx.translate(11, padT + H / 2); ctx.rotate(-Math.PI / 2);
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(o.yLabel, 0, 0);
      ctx.restore();
    }

    /* 图例 */
    if (o.legend !== false && series.length > 1) {
      var lx = padL, ly = 12;
      ctx.font = FONT_SM; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
      series.forEach(function (s, si) {
        var col = s.color || PALETTE[si % PALETTE.length];
        var label = s.name || ('序列 ' + (si + 1));
        var wdt = ctx.measureText(label).width;
        if (lx + wdt + 26 > padL + W) { lx = padL; ly += 15; }
        ctx.strokeStyle = col; ctx.lineWidth = 2.5; ctx.setLineDash(s.dash || []);
        ctx.beginPath(); ctx.moveTo(lx, ly); ctx.lineTo(lx + 14, ly); ctx.stroke();
        ctx.setLineDash([]);
        ctx.fillStyle = t.ink3;
        ctx.fillText(label, lx + 18, ly);
        lx += wdt + 34;
      });
    }
  }

  /* ---------------- 柱状图 ---------------- */

  /** o = { values:[], labels:[], colors:[], highlight:index, yMax, yLabel, xLabel, valueFormat } */
  function bars(canvas, o) {
    var c = fit(canvas), ctx = c.ctx, t = c.t;
    var padL = 44, padR = 10, padT = 12, padB = 26;
    var W = c.w - padL - padR, H = c.h - padT - padB;
    if (W <= 4 || H <= 4) return;
    var vals = o.values || [];
    if (!vals.length) return;

    var yMax = o.yMax;
    if (yMax === undefined) { yMax = Math.max.apply(null, vals); if (yMax <= 0) yMax = 1; }
    var ys = niceTicks(0, yMax, 4);
    var Y = function (v) { return padT + H - v / (ys.max || 1) * H; };

    ctx.strokeStyle = t.line2; ctx.lineWidth = 1;
    ctx.font = FONT_SM; ctx.fillStyle = t.ink4;
    ctx.textAlign = 'right'; ctx.textBaseline = 'middle';
    ys.ticks.forEach(function (v) {
      var y = Math.round(Y(v)) + 0.5;
      ctx.beginPath(); ctx.moveTo(padL, y); ctx.lineTo(padL + W, y); ctx.stroke();
      ctx.fillText(fmt(v, ys.step), padL - 6, y);
    });

    var n = vals.length;
    var slot = W / n, bw = Math.max(3, Math.min(slot * 0.68, 46));
    vals.forEach(function (v, i) {
      var x = padL + slot * i + (slot - bw) / 2;
      var y = Y(v), h = padT + H - y;
      ctx.fillStyle = (o.colors && o.colors[i]) || (i === o.highlight ? t.blue : t.line);
      if (!o.colors && i !== o.highlight) ctx.fillStyle = t.line;
      if (i === o.highlight) ctx.fillStyle = t.blue;
      roundRect(ctx, x, y, bw, Math.max(1, h), 3);
      ctx.fill();
    });

    if (o.labels) {
      ctx.fillStyle = t.ink4; ctx.font = FONT_SM;
      ctx.textAlign = 'center'; ctx.textBaseline = 'top';
      var every = Math.ceil(n / 14);
      o.labels.forEach(function (lab, i) {
        if (i % every) return;
        ctx.fillText(lab, padL + slot * i + slot / 2, padT + H + 6);
      });
    }
    ctx.strokeStyle = t.line;
    ctx.beginPath(); ctx.moveTo(padL + 0.5, padT); ctx.lineTo(padL + 0.5, padT + H); ctx.stroke();
    if (o.yLabel) {
      ctx.save(); ctx.translate(11, padT + H / 2); ctx.rotate(-Math.PI / 2);
      ctx.fillStyle = t.ink3; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(o.yLabel, 0, 0); ctx.restore();
    }
    if (o.xLabel) {
      ctx.fillStyle = t.ink3; ctx.textAlign = 'right'; ctx.textBaseline = 'bottom';
      ctx.fillText(o.xLabel, padL + W, c.h - 2);
    }
  }

  /* ---------------- 直方图 ---------------- */

  /** o = { counts:[], binLabels:[], color, yLabel, xLabel } */
  function hist(canvas, o) {
    bars(canvas, {
      values: o.counts,
      colors: o.counts.map(function () { return o.color || null; }),
      yLabel: o.yLabel || '出现次数',
      xLabel: o.xLabel,
      labels: o.binLabels
    });
  }

  return {
    PALETTE: PALETTE,
    theme: theme,
    fit: fit,
    line: line,
    bars: bars,
    hist: hist,
    niceTicks: niceTicks,
    fmt: fmt,
    roundRect: roundRect
  };
});
