/* ============================================================
   hyperlab.js —— 对照实验：学习率 与 温度
   ------------------------------------------------------------
   为什么遗传算法的实验室里要放这两样东西？

   因为它们和「种群规模 / 交叉率 / 变异率」是同一类东西：
   **超参数**。它们不参与「算」的过程本身，但决定「算得好不好」。
   第 1 章里大模型的温度和这里的变异率，调参的手感是同一件事。

   本模块自己建界面、自己画图，和 GA 那部分完全解耦。
   ============================================================ */
(function (root, factory) {
  var api = factory(root.Charts);
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.HyperLab = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function (Charts) {
  'use strict';

  /* ---------------- 小工具 ---------------- */

  function h(tag, attrs, children) {
    var e = document.createElement(tag), k;
    if (attrs) for (k in attrs) {
      if (k === 'class') e.className = attrs[k];
      else if (k === 'text') e.textContent = attrs[k];
      else if (k === 'html') e.innerHTML = attrs[k];
      else if (k.slice(0, 2) === 'on') e.addEventListener(k.slice(2), attrs[k]);
      else e.setAttribute(k, attrs[k]);
    }
    (children || []).forEach(function (c) {
      if (c === null || c === undefined) return;
      e.appendChild(typeof c === 'string' ? document.createTextNode(c) : c);
    });
    return e;
  }

  function fmt(v, n) { return Number(v).toFixed(n === undefined ? 4 : n); }

  /* ============================================================
     一、学习率：在 f(x,y) = x² + 10y² 上做梯度下降
     ------------------------------------------------------------
     这个函数是故意选的「病态」二次型：x 方向平缓（曲率 2），
     y 方向陡峭（曲率 20）。所以同一个学习率在两个方向上的
     表现完全不同 —— 这正是真实深度网络里最难调的地方。

     梯度：∂f/∂x = 2x，∂f/∂y = 20y
     y 方向的更新是 y ← y·(1 − 20·lr)，于是：
        lr < 0.05  缓慢收敛
        lr ≈ 0.05  y 方向一步到位
        lr ≈ 0.095 震荡着收敛
        lr = 0.1  震荡但不衰减（临界）
        lr > 0.1  发散
     ============================================================ */

  var GD_VIEW = { x: [-12, 12], y: [-3.4, 3.4] };

  function gdRun(lr, iterations, momentum) {
    var p = { x: -9.5, y: 2.6 };
    var v = { x: 0, y: 0 };
    var path = [{ x: p.x, y: p.y, loss: loss2d(p.x, p.y), step: 0 }];
    var diverged = false;
    for (var i = 1; i <= iterations; i++) {
      var gx = 2 * p.x, gy = 20 * p.y;
      v.x = momentum * v.x - lr * gx;
      v.y = momentum * v.y - lr * gy;
      p.x += v.x; p.y += v.y;
      var L = loss2d(p.x, p.y);
      path.push({ x: p.x, y: p.y, loss: L, step: i });
      if (!isFinite(L) || Math.abs(p.x) > 1e6 || Math.abs(p.y) > 1e6) { diverged = true; break; }
    }
    return { path: path, diverged: diverged, loss: loss2d(p.x, p.y) };
  }

  function loss2d(x, y) { return x * x + 10 * y * y; }

  function drawGD(canvasPath, canvasLoss, state) {
    var run = gdRun(state.lr, state.iterations, state.momentum);

    /* ---- 左图：等高线 + 下降轨迹 ---- */
    (function () {
      var c = Charts.fit(canvasPath), ctx = c.ctx, t = c.t;
      var padL = 34, padR = 34, padT = 10, padB = 24;
      var W = c.w - padL - padR, H = c.h - padT - padB;
      if (W < 10 || H < 10) return;

      var X = function (x) { return padL + (x - GD_VIEW.x[0]) / (GD_VIEW.x[1] - GD_VIEW.x[0]) * W; };
      var Y = function (y) { return padT + H - (y - GD_VIEW.y[0]) / (GD_VIEW.y[1] - GD_VIEW.y[0]) * H; };

      ctx.save();
      ctx.beginPath(); ctx.rect(padL, padT, W, H); ctx.clip();

      /* 等高线：x² + 10y² = level 的椭圆 */
      var levels = [0.4, 1.5, 4, 9, 18, 32, 52, 80, 115];
      ctx.lineWidth = 1;
      levels.forEach(function (lv, i) {
        var rx = Math.sqrt(lv), ry = Math.sqrt(lv / 10);
        ctx.strokeStyle = t.line;
        ctx.beginPath();
        ctx.ellipse(X(0), Y(0), rx / (GD_VIEW.x[1] - GD_VIEW.x[0]) * W,
                    ry / (GD_VIEW.y[1] - GD_VIEW.y[0]) * H, 0, 0, Math.PI * 2);
        ctx.stroke();
      });

      /* 坐标轴 */
      ctx.strokeStyle = t.line2; ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.moveTo(X(0), padT); ctx.lineTo(X(0), padT + H);
      ctx.moveTo(padL, Y(0)); ctx.lineTo(padL + W, Y(0));
      ctx.stroke(); ctx.setLineDash([]);

      /* 轨迹：颜色从浅到深，看得出先后 */
      var pts = run.path.filter(function (p) {
        return isFinite(p.x) && isFinite(p.y) && Math.abs(p.x) < 1e4 && Math.abs(p.y) < 1e4;
      });
      ctx.lineWidth = 1.6;
      for (var i = 1; i < pts.length; i++) {
        var a = Math.min(1, i / Math.max(8, pts.length * 0.5));
        ctx.strokeStyle = 'rgba(77,107,254,' + (0.18 + 0.82 * a).toFixed(3) + ')';
        ctx.beginPath();
        ctx.moveTo(X(pts[i - 1].x), Y(pts[i - 1].y));
        ctx.lineTo(X(pts[i].x), Y(pts[i].y));
        ctx.stroke();
      }
      if (pts.length) {
        ctx.fillStyle = t.good;
        ctx.beginPath(); ctx.arc(X(pts[0].x), Y(pts[0].y), 4, 0, Math.PI * 2); ctx.fill();
        var last = pts[pts.length - 1];
        ctx.fillStyle = run.diverged ? t.bad : t.blue;
        ctx.beginPath(); ctx.arc(X(last.x), Y(last.y), 4.5, 0, Math.PI * 2); ctx.fill();
      }
      /* 最优点 */
      ctx.strokeStyle = t.good; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.arc(X(0), Y(0), 4, 0, Math.PI * 2); ctx.stroke();

      ctx.restore();

      ctx.fillStyle = t.ink4; ctx.font = '11px sans-serif';
      ctx.textAlign = 'center'; ctx.textBaseline = 'top';
      ctx.fillText('绿点=起点 (−9.5, 2.6)', padL + W / 2, padT + H + 6);
      ctx.textAlign = 'left'; ctx.textBaseline = 'top';
      ctx.fillStyle = t.good; ctx.fillText('最优 (0,0)', padL + 4, padT + 2);
    })();

    /* ---- 右图：损失曲线（对数轴） ---- */
    (function () {
      var series = [{
        name: 'log₁₀ 损失',
        color: Charts.PALETTE[0],
        points: run.path.map(function (p) {
          var l = Math.max(1e-12, p.loss);
          return [p.step, Math.log(l) / Math.LN10];
        })
      }];
      Charts.line(canvasLoss, {
        series: series,
        xLabel: '迭代次数',
        yLabel: 'log₁₀ f(x,y)',
        legend: false,
        hLines: [{ y: -1.5, label: '接近收敛', color: Charts.theme().good }]
      });
    })();

    return run;
  }

  /* ============================================================
     二、温度：softmax 采样
     ------------------------------------------------------------
     p_i = exp(z_i / T) / Σ_j exp(z_j / T)

     T → 0  概率全部压到最大的那一项上，输出变得确定、重复
     T = 1  就是模型原本的分布
     T 很大  趋近均匀分布，输出变得随机、发散
     ============================================================ */

  var TEMP_LOGITS = [3.2, 2.4, 1.6, 1.1, 0.6, 0.2, -0.4, -1.2];
  var TEMP_LABELS = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'];

  function softmax(logits, T) {
    var T_ = Math.max(1e-6, T);
    var m = -Infinity, i;
    for (i = 0; i < logits.length; i++) if (logits[i] > m) m = logits[i];
    var exps = [], sum = 0;
    for (i = 0; i < logits.length; i++) { var e = Math.exp((logits[i] - m) / T_); exps.push(e); sum += e; }
    return exps.map(function (e) { return e / sum; });
  }

  function entropy(probs) {
    var H = 0;
    for (var i = 0; i < probs.length; i++) if (probs[i] > 0) H -= probs[i] * Math.log(probs[i]);
    return H;
  }

  /** 按概率分布抽 n 次，返回每个选项被抽中的次数 */
  function sampleCounts(probs, n) {
    var cum = [], acc = 0, i;
    for (i = 0; i < probs.length; i++) { acc += probs[i]; cum.push(acc); }
    var counts = new Array(probs.length).fill(0);
    for (var t = 0; t < n; t++) {
      var r = Math.random() * acc;
      for (i = 0; i < cum.length; i++) { if (r <= cum[i]) { counts[i]++; break; } }
      if (i === cum.length) counts[cum.length - 1]++;
    }
    return counts;
  }

  /* ============================================================
     界面
     ============================================================ */

  function slider(parent, spec, onChange) {
    var out = { value: spec.value };
    var input = h('input', {
      type: 'range', min: spec.min, max: spec.max, step: spec.step, value: spec.value
    });
    var num = h('input', {
      type: 'number', min: spec.min, max: spec.max, step: spec.step, value: spec.value,
      class: 'numbox'
    });
    var val = h('span', { class: 'val', text: spec.format ? spec.format(spec.value) : spec.value });

    function commit(v, from) {
      v = Number(v);
      if (!isFinite(v)) return;
      v = Math.max(spec.min, Math.min(spec.max, v));
      out.value = v;
      if (from !== 'range') input.value = v;
      if (from !== 'num') num.value = v;
      val.textContent = spec.format ? spec.format(v) : v;
      onChange(v);
    }
    input.addEventListener('input', function () { commit(input.value, 'range'); });
    num.addEventListener('input', function () { commit(num.value, 'num'); });

    parent.appendChild(h('div', { class: 'ctl' }, [
      h('div', { class: 'ctl-head' }, [
        h('label', { text: spec.label }),
        h('div', { class: 'ctl-val' }, [num, val])
      ]),
      input,
      spec.hint ? h('div', { class: 'ctl-hint', text: spec.hint }) : null
    ]));
    out.set = function (v) { commit(v); };
    return out;
  }

  function init(container) {
    var state = { lr: 0.045, iterations: 60, momentum: 0, temperature: 0.7, samples: 2000 };

    var canvasPath = h('canvas', { class: 'cv cv-gd', id: 'hcv-path' });
    var canvasLoss = h('canvas', { class: 'cv cv-loss', id: 'hcv-loss' });
    var canvasProb = h('canvas', { class: 'cv cv-prob', id: 'hcv-prob' });
    var canvasHist = h('canvas', { class: 'cv cv-hist', id: 'hcv-hist' });
    var gdReadout = h('div', { class: 'readout' });
    var tempReadout = h('div', { class: 'readout' });

    var gdCtl = h('div', { class: 'controls' });
    var tempCtl = h('div', { class: 'controls' });

    container.appendChild(h('div', { class: 'hyper-block' }, [
      h('h2', { text: '对照实验一 · 学习率' }),
      h('p', { class: 'hyper-lede', html:
        '在 <code>f(x, y) = x² + 10y²</code> 上用梯度下降。这个函数 x 方向平缓、y 方向陡峭，' +
        '所以同一个学习率在两个方向上的表现完全不同 —— 这正是真实神经网络里最难调的地方。' }),
      h('div', { class: 'stage-row' }, [
        gdCtl,
        h('div', { class: 'stage' }, [
          h('div', { class: 'cv-row' }, [canvasPath, canvasLoss]),
          gdReadout
        ])
      ])
    ]));

    container.appendChild(h('div', { class: 'hyper-block' }, [
      h('h2', { text: '对照实验二 · 温度' }),
      h('p', { class: 'hyper-lede', html:
        '给 8 个候选（A–H）一组固定的打分 z（logits），按 ' +
        '<code>p<sub>i</sub> = exp(z<sub>i</sub> / T) / Σ exp(z<sub>j</sub> / T)</code> ' +
        '算概率分布，再按这个分布采样 2000 次。温度不改变「谁更可能」，只改变「差距被放大多少」。' }),
      h('div', { class: 'stage-row' }, [
        tempCtl,
        h('div', { class: 'stage' }, [
          h('div', { class: 'cv-row' }, [canvasProb, canvasHist]),
          tempReadout
        ])
      ])
    ]));

    function renderGD() {
      var run = drawGD(canvasPath, canvasLoss, state);
      var t = Charts.theme();
      var status, cls;
      if (run.diverged) { status = '发散了 —— 参数跑到无穷大'; cls = 'pill r'; }
      else if (run.loss < 1e-6) { status = '已经收敛到最优点'; cls = 'pill g'; }
      else if (state.lr >= 0.1) { status = '临界：y 方向在震荡但不衰减'; cls = 'pill w'; }
      else if (state.lr < 0.02) { status = '太慢了 —— 步长小到看不出进展'; cls = 'pill w'; }
      else { status = '正常下降'; cls = 'pill g'; }
      gdReadout.innerHTML =
        '<span class="' + cls + '">' + status + '</span>' +
        '<span>最终损失 <b>' + (isFinite(run.loss) ? run.loss.toExponential(2) : '∞') + '</b></span>' +
        '<span>实际迭代 <b>' + (run.path.length - 1) + '</b> 次</span>' +
        '<span class="muted">x 方向衰减因子 ' + Math.abs(1 - 2 * state.lr).toFixed(3) +
        '，y 方向 ' + Math.abs(1 - 20 * state.lr).toFixed(3) + '</span>';
    }

    function renderTemp() {
      var probs = softmax(TEMP_LOGITS, state.temperature);
      var counts = sampleCounts(probs, state.samples);
      var argmax = probs.indexOf(Math.max.apply(null, probs));
      var t = Charts.theme();

      Charts.bars(canvasProb, {
        values: probs,
        labels: TEMP_LABELS,
        highlight: argmax,
        yMax: 1,
        yLabel: '概率',
        xLabel: '候选'
      });
      Charts.bars(canvasHist, {
        values: counts,
        labels: TEMP_LABELS,
        highlight: counts.indexOf(Math.max.apply(null, counts)),
        yLabel: '采样次数',
        xLabel: '候选（2000 次采样）'
      });

      var H = entropy(probs);
      var Hmax = Math.log(probs.length);
      tempReadout.innerHTML =
        '<span class="pill">p(A) = ' + (probs[0] * 100).toFixed(1) + '%</span>' +
        '<span class="pill">最大概率 ' + (probs[argmax] * 100).toFixed(1) + '%（' + TEMP_LABELS[argmax] + '）</span>' +
        '<span>分布熵 <b>' + H.toFixed(3) + '</b> / 最大 ' + Hmax.toFixed(3) +
        '（' + (H / Hmax * 100).toFixed(0) + '% 随机）</span>';
    }

    slider(gdCtl, {
      label: '学习率 lr', min: 0.001, max: 0.2, step: 0.001, value: state.lr,
      format: function (v) { return Number(v).toFixed(3); },
      hint: 'y 方向曲率是 20，所以 lr 超过 0.1 就会发散'
    }, function (v) { state.lr = v; renderGD(); });

    slider(gdCtl, {
      label: '迭代次数', min: 5, max: 500, step: 1, value: state.iterations,
      hint: '步数不够也看不到收敛'
    }, function (v) { state.iterations = v; renderGD(); });

    slider(gdCtl, {
      label: '动量 momentum', min: 0, max: 0.99, step: 0.01, value: 0,
      hint: '攒一点「惯性」，能缓解震荡，但也会让本来稳定的 lr 变得不稳定'
    }, function (v) { state.momentum = v; renderGD(); });

    slider(tempCtl, {
      label: '温度 T', min: 0.05, max: 3, step: 0.01, value: state.temperature,
      hint: 'T→0 几乎必然选 A；T 大时趋近均匀分布'
    }, function (v) { state.temperature = v; renderTemp(); });

    slider(tempCtl, {
      label: '采样次数', min: 100, max: 5000, step: 100, value: state.samples,
      hint: '采样次数越多，直方图越接近左边的概率柱'
    }, function (v) { state.samples = v; renderTemp(); });

    function rerender() { renderGD(); renderTemp(); }
    rerender();

    return { rerender: rerender, state: state };
  }

  return {
    init: init,
    softmax: softmax,
    entropy: entropy,
    sampleCounts: sampleCounts,
    loss2d: loss2d,
    gdRun: gdRun,
    TEMP_LOGITS: TEMP_LOGITS,
    TEMP_LABELS: TEMP_LABELS
  };
});

/* ============================================================
   登记成一个标签页（由 shell.js 负责在切换时调用 boot / resize）
   ============================================================ */
if (typeof window !== 'undefined' && window.GALab) {
  window.GALab.registerTab('hyper', {
    boot: function () {
      var host = document.getElementById('hyperRoot');
      if (host) window.__hyper = window.HyperLab.init(host);
    },
    resize: function () {
      if (window.__hyper) window.__hyper.rerender();
    }
  });
}
