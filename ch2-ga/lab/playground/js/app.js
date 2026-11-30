/* ============================================================
   app.js —— 互动实验台的界面绑定
   ------------------------------------------------------------
   这个标签页是「动手玩参数」用的：内置一份 JS 参考实现，
   调滑块、看曲线，理解算法是怎么动的。

   想看你自己的 Python 代码跑出来的结果，切到「回放我的实验」
   （replay.js）—— 那边读的是 run.py 导出的日志。

   主线只有一条：**永远只改一个参数，然后看曲线怎么变。**
   ============================================================ */
(function () {
  'use strict';

  var GA = window.GA;
  var Problems = window.GAProblems;
  var Charts = window.Charts;
  var Render = window.Render;

  /* ============================================================
     参数表 —— 界面上所有滑块/下拉框都是从这里生成的
     ============================================================ */
  var CONTROLS = [
    { key: 'populationSize', label: '种群规模', min: 10, max: 500, step: 1, dec: 0,
      hint: '每代有多少个候选解。太小容易早熟，太大每代都更贵。' },
    { key: 'maxGenerations', label: '最大代数', min: 10, max: 2000, step: 10, dec: 0,
      hint: '跑到多少代就停。GA 不会自己知道「已经够好了」。' },
    { key: 'crossoverRate', label: '交叉率', min: 0, max: 1, step: 0.01, dec: 2,
      hint: '有多大概率让两个父代真的重组。典型 0.6–0.95。' },
    { key: 'mutationRate', label: '变异率', min: 0, max: 0.5, step: 0.001, dec: 3,
      hint: '每个基因发生变异的概率。设成 0 试试 —— 多样性会塌掉。' },
    { key: 'mutationStrength', label: '变异强度', min: 0.01, max: 1, step: 0.01, dec: 2,
      hint: '实数编码专用：高斯噪声相对于取值范围的强度。',
      showIf: function (p) { return p.kind === 'real'; } },
    { key: 'elitism', label: '精英保留', min: 0, max: 10, step: 1, dec: 0,
      hint: '每代原样复制几个最优个体。设成 0 时最优曲线会抖。' },
    { key: 'selection', label: '选择策略', type: 'select',
      options: [['roulette', '轮盘赌'], ['tournament', '锦标赛'], ['rank', '排名']],
      hint: '按什么规则挑父母。三种的选择压力差别很大。' },
    { key: 'tournamentSize', label: '锦标赛规模 k', min: 2, max: 10, step: 1, dec: 0,
      hint: 'k 越大，强者越容易通吃；k=2 时压力最轻。',
      showIf: function (p, c) { return c.selection === 'tournament'; } },
    { key: 'crossoverType', label: '交叉方式', type: 'select',
      options: [['auto', '自动（按编码挑）'], ['single', '单点'], ['two', '两点'],
                ['uniform', '均匀'], ['arithmetic', '算术（实数）'], ['ox', 'OX（排列）']],
      hint: '「自动」会按编码类型选：二进制→单点，实数→算术，排列→OX。' },
    { key: 'seed', label: '随机种子', type: 'number', min: 0, max: 999999, step: 1,
      hint: '固定它，同一组参数的结果就能复现。做对照实验必须固定。' }
  ];

  var PRESETS = [
    { name: '问题默认', desc: '每个问题自带的推荐起点',
      apply: function (p) { return clone(p.defaults); } },
    { name: '关掉变异', desc: 'mutationRate = 0，看多样性怎么塌',
      apply: function () { return { mutationRate: 0 }; } },
    { name: '早熟收敛', desc: '小种群 + 强选择压力 + 高精英',
      apply: function () { return { populationSize: 20, tournamentSize: 8, elitism: 6, selection: 'tournament', mutationRate: 0.001 }; } },
    { name: '稳扎稳打', desc: '大种群 + 弱选择压力 + 足够代数',
      apply: function () { return { populationSize: 300, tournamentSize: 2, elitism: 2, selection: 'tournament', maxGenerations: 1000 }; } },
    { name: '没有精英', desc: 'elitism = 0，看最优曲线出现锯齿',
      apply: function () { return { elitism: 0 }; } }
  ];

  /* ============================================================
     状态
     ============================================================ */
  var state = {
    problemId: 'onemax',
    problem: null,
    config: null,
    engine: null,
    running: false,
    timer: null,
    speed: 12,
    saved: [],
    savedSeq: 0,
    stepDone: {}          // 指南里哪些步骤已经点过
  };

  function clone(o) {
    var r = {}, k;
    for (k in o) r[k] = o[k];
    return r;
  }

  function $(id) { return document.getElementById(id); }
  function el(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text !== undefined) e.textContent = text;
    return e;
  }

  /* ============================================================
     问题切换
     ============================================================ */
  function loadProblem(id, keepConfig) {
    state.problemId = id;
    state.problem = Problems.get(id);
    var keep = keepConfig ? state.config : null;
    state.config = clone(state.problem.defaults);
    state.config.seed = keep && keep.seed !== undefined ? keep.seed : 42;
    state.config.crossoverType = keep && keep.crossoverType ? keep.crossoverType : 'auto';
    state.config.crossoverRate = keep && keep.crossoverRate !== undefined ? keep.crossoverRate : 0.9;
    state.config.problem = state.problem;
    state.saved = [];
    state.savedSeq = 0;
    state.stepDone = {};
    buildControls();
    resetEngine();
  }

  function resetEngine() {
    state.engine = GA.createEngine(state.config);
    renderAll();
  }

  var GUIDES = window.GA_GUIDES || {};
  function currentGuide() { return GUIDES[state.problemId] || null; }

  /** 画布上方的「这个问题在求什么 / 这张图在画什么」说明卡（只在换问题时重建） */
  function renderProbCard() {
    var box = $('probCard');
    if (!box) return;
    if (box.getAttribute('data-problem') === state.problem.id) return;
    box.setAttribute('data-problem', state.problem.id);
    box.innerHTML = Render.infoHTML(state.problem, currentGuide());
  }

  /* ============================================================
     「跟着文档做实验」—— 文档站里写的对照实验，在这里一键套用并运行
     ------------------------------------------------------------
     这一块是文档站和实验室之间的接口：文档页 2.5 / 2.6 / 2.7 讲情景和
     解析思路，把「要做哪几组对照实验」写清楚；学生点链接进来之后，
     这里直接给出按钮 —— 点一下，参数自动填好、直接跑到最大代数、
     曲线上就多出一条可以对比的线。
     ============================================================ */
  function renderGuide() {
    var box = $('guidePanel');
    if (!box) return;
    var g = currentGuide();
    if (!g) { box.innerHTML = ''; return; }

    var h = '<div class="ghead"><b>跟着文档做实验</b>' +
            '<span>' + (g.intro || '每组只改一个参数') + '</span>' +
            (g.doc ? '<a href="' + g.doc + '" target="_blank" rel="noopener">' +
                     '完整情景与解析 → ' + g.docLabel + '</a>' : '') +
            '</div><div class="steps">';
    g.steps.forEach(function (st, i) {
      h += '<div class="step' + (state.stepDone[i] ? ' done' : '') + '" data-step="' + i + '">' +
           '<div class="n">' + (i + 1) + '</div>' +
           '<b>' + st.title + '</b>' +
           '<div class="d">' + st.desc + '</div>' +
           '<button type="button" data-run="' + i + '">' +
           (st.run ? '套用并运行' : '套用参数') + '</button>' +
           '</div>';
    });
    h += '</div>';
    var done = g.steps.filter(function (_st, i) { return state.stepDone[i]; }).length;
    if (done === g.steps.length && g.next) {
      h += '<p class="gdone">✓ 这一组实验做完了。' +
           '<a href="' + g.next.href + '" target="_blank" rel="noopener">' +
           g.next.label + ' →</a></p>';
    } else if (g.next) {
      h += '<p class="gdone muted">已完成 ' + done + ' / ' + g.steps.length +
           ' 步 · <a href="' + g.next.href + '" target="_blank" rel="noopener">' +
           g.next.label + '</a></p>';
    }
    box.innerHTML = h;

    Array.prototype.forEach.call(box.querySelectorAll('button[data-run]'), function (b) {
      b.addEventListener('click', function () {
        applyStep(Number(b.getAttribute('data-run')));
      });
    });
  }

  function applyStep(i) {
    var g = currentGuide();
    if (!g || !g.steps[i]) return;
    var st = g.steps[i];
    stop();
    var patch = (typeof st.apply === 'function') ? st.apply(state.config) : (st.apply || {});
    for (var k in patch) state.config[k] = patch[k];
    state.config.problem = state.problem;
    state.stepDone[i] = true;
    buildControls();                       // 滑块跟着参数走
    state.engine = GA.createEngine(state.config);
    if (st.run) { runToEnd(); } else { renderAll(); }
    renderGuide();
  }

  /**
   * 「现在发生了什么」：每跑一代就刷新一次，用大白话把画面翻译一遍。
   * 看不懂图的时候，读这一句就够了。
   */
  function renderNarration() {
    var box = $('liveNarration');
    if (!box || !state.engine) return;
    var text = Render.narrate(state.problem, state.engine.population,
                              state.engine.generation);
    if (box.textContent !== text) box.textContent = text;
  }

  /* ============================================================
     参数控件
     ============================================================ */
  function buildControls() {
    var box = $('controls');
    box.innerHTML = '';
    CONTROLS.forEach(function (spec) {
      if (spec.showIf && !spec.showIf(state.problem, state.config)) return;

      var row = el('div', 'ctl');
      var head = el('div', 'ctl-head');
      head.appendChild(el('label', null, spec.label));

      var input;
      if (spec.type === 'select') {
        input = document.createElement('select');
        spec.options.forEach(function (o) {
          var opt = document.createElement('option');
          opt.value = o[0]; opt.textContent = o[1];
          if (state.config[spec.key] === o[0]) opt.selected = true;
          input.appendChild(opt);
        });
        input.addEventListener('change', function () {
          state.config[spec.key] = input.value;
          buildControls();
          resetEngine();
        });
        var wrap = el('div', 'ctl-select');
        wrap.appendChild(input);
        head.appendChild(wrap);
      } else if (spec.type === 'number') {
        input = document.createElement('input');
        input.type = 'number';
        input.className = 'numbox';
        input.min = spec.min; input.max = spec.max; input.step = spec.step;
        input.value = state.config[spec.key];
        input.addEventListener('change', function () {
          state.config[spec.key] = Number(input.value) || 0;
          resetEngine();
        });
        head.appendChild(input);
      } else {
        var num = document.createElement('input');
        num.type = 'number';
        num.className = 'numbox';
        num.min = spec.min; num.max = spec.max; num.step = spec.step;
        num.value = state.config[spec.key];
        head.appendChild(num);

        input = document.createElement('input');
        input.type = 'range';
        input.min = spec.min; input.max = spec.max; input.step = spec.step;
        input.value = state.config[spec.key];

        (function (spec, input, num) {
          function set(v, from) {
            v = Number(v);
            if (!isFinite(v)) return;
            v = Math.max(spec.min, Math.min(spec.max, v));
            state.config[spec.key] = v;
            if (from !== 'range') input.value = v;
            if (from !== 'num') num.value = v;
            resetEngine();
          }
          input.addEventListener('input', function () { set(input.value, 'range'); });
          num.addEventListener('input', function () { set(num.value, 'num'); });
        })(spec, input, num);
      }

      row.appendChild(head);
      if (input.type === 'range') row.appendChild(input);
      if (spec.hint) row.appendChild(el('div', 'ctl-hint', spec.hint));
      box.appendChild(row);
    });

    var pbox = $('presets');
    pbox.innerHTML = '';
    PRESETS.forEach(function (p) {
      var b = el('button', 'preset', p.name);
      b.type = 'button';
      b.title = p.desc;
      b.addEventListener('click', function () {
        var patch = p.apply(state.problem, state.config);
        for (var k in patch) state.config[k] = patch[k];
        state.config.problem = state.problem;
        buildControls();
        resetEngine();
      });
      pbox.appendChild(b);
    });
  }

  /* ============================================================
     运行控制
     ============================================================ */
  function maxGen() { return state.config.maxGenerations; }
  function finished() {
    return state.engine.converged || state.engine.generation >= maxGen();
  }

  function start() {
    if (state.running || finished()) return;
    state.running = true;
    updateRunBar();
    tick();
  }

  function stop() {
    state.running = false;
    if (state.timer) { clearTimeout(state.timer); state.timer = null; }
    updateRunBar();
  }

  function tick() {
    if (!state.running) return;
    var delay = Math.max(16, Math.round(1000 / state.speed));
    var perTick = Math.max(1, Math.round(state.speed * delay / 1000));
    for (var i = 0; i < perTick; i++) {
      if (finished()) break;
      state.engine.step();
    }
    renderAll();
    if (finished()) { stop(); return; }
    state.timer = setTimeout(tick, delay);
  }

  function stepOnce() {
    stop();
    if (finished()) return;
    state.engine.step();
    renderAll();
  }

  function runToEnd() {
    stop();
    var cap = maxGen();
    while (!finished()) {
      state.engine.step();
      if (state.engine.generation >= cap) break;
    }
    renderAll();
  }

  function updateRunBar() {
    var b = $('btnRun');
    b.textContent = state.running ? '⏸ 暂停' : '▶ 开始';
    b.classList.toggle('on', state.running);
    $('speedVal').textContent = state.speed + ' 代/秒';
  }

  /* ============================================================
     保存曲线对比
     ============================================================ */
  var SAVED_COLORS = ['#e0663a', '#0f9a63', '#a44fd0', '#c9a227', '#2aa3b8', '#d0456a'];

  function saveRun() {
    if (!state.engine.history.length) return;
    state.saved.push({
      label: '#' + (++state.savedSeq),
      color: SAVED_COLORS[state.saved.length % SAVED_COLORS.length],
      history: state.engine.history.map(clone),
      summary: describeConfig()
    });
    if (state.saved.length > 6) state.saved.shift();
    renderSavedList();
    renderCharts();
  }

  function describeConfig() {
    var c = state.config;
    return 'N=' + c.populationSize + ' G=' + c.maxGenerations +
           ' pc=' + c.crossoverRate + ' pm=' + c.mutationRate +
           ' ' + c.selection + (c.selection === 'tournament' ? '(' + c.tournamentSize + ')' : '') +
           ' elite=' + c.elitism + ' seed=' + c.seed;
  }

  function renderSavedList() {
    var box = $('savedList');
    box.innerHTML = '';
    if (!state.saved.length) {
      box.appendChild(el('span', 'muted small',
        '还没有保存的对照曲线。改一个参数、跑一次、点「保存曲线对比」，两条线就叠在同一张图上。'));
      return;
    }
    state.saved.forEach(function (s, i) {
      var chip = el('span', 'chip');
      var dot = el('i', 'dot');
      dot.style.background = s.color;
      chip.appendChild(dot);
      chip.appendChild(el('b', null, s.label));
      chip.appendChild(el('span', 'chip-sum', s.summary));
      var x = el('button', 'chip-x', '×');
      x.type = 'button';
      x.title = '移除这条曲线';
      x.addEventListener('click', function () {
        state.saved.splice(i, 1);
        renderSavedList(); renderCharts();
      });
      chip.appendChild(x);
      box.appendChild(chip);
    });
  }

  function clearSaved() {
    state.saved = [];
    state.savedSeq = 0;
    renderSavedList();
    renderCharts();
  }

  /* ============================================================
     指标面板
     ============================================================ */
  function renderReadout() {
    var s = state.engine.stats();
    var p = state.problem;
    var box = $('readout');
    box.innerHTML = '';

    function metric(label, value, cls) {
      var d = el('div', 'metric' + (cls ? ' ' + cls : ''));
      d.appendChild(el('span', 'metric-k', label));
      d.appendChild(el('span', 'metric-v', value));
      return d;
    }

    box.appendChild(metric('当前代数', s.generation + ' / ' + maxGen()));
    box.appendChild(metric('最优适应度', trim(s.best), 'good'));
    box.appendChild(metric('平均适应度', trim(s.mean)));
    box.appendChild(metric('最差适应度', trim(s.worst)));
    box.appendChild(metric('适应度评价次数', String(state.engine.evaluations)));

    var divMetric = el('div', 'metric wide');
    divMetric.appendChild(el('span', 'metric-k', '种群多样性'));
    var bar = el('div', 'divbar');
    var fill = el('i');
    fill.style.width = Math.max(0, Math.min(1, s.diversity)) * 100 + '%';
    fill.style.background = s.diversity < 0.05 ? 'var(--bad)'
      : s.diversity < 0.2 ? 'var(--warn)' : 'var(--good)';
    bar.appendChild(fill);
    divMetric.appendChild(bar);
    divMetric.appendChild(el('span', 'metric-v small', s.diversity.toFixed(3)));
    box.appendChild(divMetric);

    var status = el('div', 'readout-status');
    var pill;
    if (state.engine.converged) pill = el('span', 'pill w', '已停止：最优值连续多代不再提升');
    else if (s.diversity < 0.02 && s.generation > 10) pill = el('span', 'pill r', '多样性已耗尽 —— 再跑也很难变好');
    else if (finished()) pill = el('span', 'pill g', '已跑到设定的最大代数');
    else if (state.running) pill = el('span', 'pill', '运行中');
    else pill = el('span', 'pill n', '就绪');
    status.appendChild(pill);
    status.appendChild(el('span', 'muted small', p.targetLabel || ''));
    box.appendChild(status);

    var best = state.engine.best();
    var desc = el('div', 'readout-desc');
    desc.appendChild(el('span', 'metric-k', '当前最优个体'));
    desc.appendChild(el('code', 'bestdesc', best ? p.describe(best.genes) : '—'));
    box.appendChild(desc);
  }

  function trim(v) {
    if (v === null || v === undefined || !isFinite(v)) return '—';
    var a = Math.abs(v);
    if (a >= 10000) return v.toExponential(3);
    if (a >= 100) return v.toFixed(2);
    if (a >= 1) return v.toFixed(4);
    return v.toFixed(6);
  }

  /* ============================================================
     曲线
     ============================================================ */
  function toPoints(history, key) {
    return history.map(function (h) { return [h.generation, h[key]]; });
  }

  function renderCharts() {
    var series = [
      { name: '最优适应度（本次）', color: Charts.PALETTE[0], width: 2.2,
        points: toPoints(state.engine.history, 'best') },
      { name: '平均适应度（本次）', color: Charts.PALETTE[0], width: 1.4, dash: [5, 4],
        points: toPoints(state.engine.history, 'mean') }
    ];
    state.saved.forEach(function (s) {
      series.push({ name: s.label + ' 最优', color: s.color, width: 1.8,
        points: toPoints(s.history, 'best') });
    });
    Charts.line($('fitnessChart'), {
      series: series, xLabel: '代数', yLabel: '适应度', xMin: 0, xMax: maxGen()
    });

    var dseries = [{
      name: '种群多样性（本次）', color: Charts.PALETTE[2], width: 2,
      points: toPoints(state.engine.history, 'diversity')
    }];
    state.saved.forEach(function (s) {
      dseries.push({ name: s.label + ' 多样性', color: s.color, width: 1.4, dash: [5, 4],
        points: toPoints(s.history, 'diversity') });
    });
    Charts.line($('diversityChart'), {
      series: dseries, xLabel: '代数', yLabel: '多样性', yMin: 0, yMax: 1,
      xMin: 0, xMax: maxGen()
    });
  }

  /* ============================================================
     主画布
     ============================================================ */
  function renderView() {
    Render.view($('view'), state.problem, state.engine.population);
  }

  /* ============================================================
     导出 CSV
     ============================================================ */
  function exportCsv() {
    var lines = ['generation,best,mean,worst,diversity'];
    state.engine.history.forEach(function (h) {
      lines.push([h.generation, h.best, h.mean, h.worst, h.diversity].join(','));
    });
    state.saved.forEach(function (s) {
      lines.push('# 对照 ' + s.label + ' ' + s.summary);
      s.history.forEach(function (h) {
        lines.push([h.generation, h.best, h.mean, h.worst, h.diversity].join(','));
      });
    });
    var blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8' });
    var a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'ga-' + state.problemId + '-seed' + state.config.seed + '.csv';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 2000);
  }

  /* ============================================================
     总渲染
     ============================================================ */
  function renderAll() {
    if (!state.engine) return;
    renderProbCard();
    renderGuide();
    renderView();
    renderNarration();
    renderCharts();
    renderReadout();
    updateRunBar();
  }

  /* ============================================================
     启动
     ============================================================ */
  function boot() {
    var tabs = $('problemTabs');
    Problems.list.forEach(function (item) {
      var b = el('button', 'ptab', item.label);
      b.type = 'button';
      b.setAttribute('data-problem', item.id);
      b.addEventListener('click', function () {
        stop();
        document.querySelectorAll('.ptab').forEach(function (x) { x.classList.remove('on'); });
        b.classList.add('on');
        loadProblem(item.id, false);
        window.GALab.switchTab('ga');
      });
      tabs.appendChild(b);
    });

    /* ?problem=tsp 可以直接打开某个问题，方便老师把链接发给学生 */
    var wanted = null;
    var m = /[?&]problem=([a-z]+)/i.exec(location.search);
    if (m) {
      var id = m[1].toLowerCase();
      Problems.list.forEach(function (item) { if (item.id === id) wanted = id; });
    }
    var active = tabs.querySelector('.ptab[data-problem="' + (wanted || 'onemax') + '"]')
      || tabs.querySelector('.ptab');
    Array.prototype.forEach.call(tabs.querySelectorAll('.ptab'), function (x) {
      x.classList.toggle('on', x === active);
    });

    $('btnRun').addEventListener('click', function () { state.running ? stop() : start(); });
    $('btnStep').addEventListener('click', stepOnce);
    $('btnFinish').addEventListener('click', runToEnd);
    $('btnReset').addEventListener('click', function () { stop(); resetEngine(); });
    $('btnSave').addEventListener('click', saveRun);
    $('btnClearSaved').addEventListener('click', clearSaved);
    $('btnCsv').addEventListener('click', exportCsv);

    var speed = $('speed');
    speed.addEventListener('input', function () {
      state.speed = Number(speed.value);
      updateRunBar();
    });
    state.speed = Number(speed.value);

    loadProblem(active.getAttribute('data-problem'), false);

    /* ?run=60 载入后直接跑 60 代。
       老师做课件截图、或者想把「跑到第 60 代的画面」做成链接发给学生时很方便。 */
    var rm = /[?&]run=(\d+)/i.exec(location.search);
    if (rm) {
      var target = Math.min(Number(rm[1]), maxGen());
      state.engine.runTo(target);
    }
    renderAll();

    document.addEventListener('keydown', function (e) {
      if (window.GALab.currentTab() !== 'ga') return;
      if (/input|select|textarea/i.test((e.target.tagName || ''))) return;
      if (e.code === 'Space') { e.preventDefault(); state.running ? stop() : start(); }
      else if (e.code === 'ArrowRight') { e.preventDefault(); stepOnce(); }
    });
  }

  window.GALab.registerTab('ga', {
    boot: boot,
    resize: renderAll,
    stop: stop
  });
})();
