/* ============================================================
   replay.js —— 回放你自己的 Python 实验结果
   ------------------------------------------------------------
   流程：

     你在 ga/lab/ 下跑
         uv run python run.py --problem tsp --seed 7
     run.py 把每一代的种群和统计量导出成 results/last-run.json
     这个页面把它读进来，拖时间轴就能看整个迭代过程

   为什么要有这个页面：可视化前端是纯静态的，它不可能自己去调用
   Python。所以分工是——**Python 负责算，前端负责看**。

   加载方式有三种，因为双击打开 HTML 时浏览器会拦住 fetch：
     ① 内置演示数据（读 results/demo-log.js，用 <script> 加载，file:// 也能用）
     ② 选一个本地 .json 文件（用 FileReader 读，file:// 也能用）
     ③ URL 参数 ?log=... （走 fetch，需要 http 服务）
   ============================================================ */
(function () {
  'use strict';

  var Charts = window.Charts;
  var Render = window.Render;

  var $ = function (id) { return document.getElementById(id); };

  function el(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text !== undefined) e.textContent = text;
    return e;
  }

  var state = {
    data: null,
    primary: -1,
    snapIndex: 0,
    playing: false,
    timer: null,
    speed: 4,
    booted: false
  };

  /* ============================================================
     载入数据
     ============================================================ */

  function setStatus(msg, cls) {
    var box = $('replayStatus');
    if (!box) return;
    box.className = 'replay-status' + (cls ? ' ' + cls : '');
    box.innerHTML = msg;
  }

  function demoLogLoaded() {
    return window.GA_LAB_LOG || null;
  }

  function loadDemo() {
    var existing = demoLogLoaded();
    if (existing) { useData(existing, '内置演示数据'); return; }
    setStatus('正在加载内置演示数据……');
    var s = document.createElement('script');
    s.src = '../results/demo-log.js';
    s.onload = function () {
      var d = demoLogLoaded();
      if (d) useData(d, '内置演示数据');
      else setStatus('加载了 demo-log.js，但里面没有数据。', 'bad');
    };
    s.onerror = function () {
      setStatus('找不到 <code>../results/demo-log.js</code>。<br>' +
        '在 <code>ga/lab/</code> 目录下跑一次 <code>uv run python run.py --demo</code> 就有了。', 'bad');
    };
    document.head.appendChild(s);
  }

  function loadFromUrl(url) {
    setStatus('正在读取 ' + url + ' ……');
    fetch(url).then(function (r) {
      if (!r.ok) throw new Error('HTTP ' + r.status);
      return r.json();
    }).then(function (d) {
      useData(d, url);
    }).catch(function (e) {
      setStatus('读不到 <code>' + url + '</code>：' + e.message +
        '<br>直接双击打开 HTML 时浏览器不允许 fetch 本地文件。' +
        '改用下面的「选择本地文件」，或者跑一个本地服务器。', 'bad');
    });
  }

  function useData(payload, sourceName) {
    if (!payload || payload.format !== 'ga/lab-log') {
      setStatus('这个文件不是本实验室的日志（缺少 <code>format: "ga/lab-log"</code>）。' +
        '<br>日志要用 <code>uv run python run.py --export ...</code> 生成。', 'bad');
      return;
    }
    var runs = payload.runs || [];
    if (!runs.length) {
      setStatus('这份日志里一条运行记录都没有。', 'bad');
      return;
    }
    state.data = payload;
    state.primary = 0;
    state.snapIndex = 0;
    stopPlay();

    setStatus('✔ 已载入 <b>' + (sourceName || '数据') + '</b>：' +
      runs.length + ' 条运行记录' +
      (payload.created_at ? '，生成于 ' + payload.created_at : '') +
      (payload.note ? '<br><span class="muted">' + payload.note + '</span>' : ''), 'ok');

    buildRunList();
    renderAll();
  }

  /* ============================================================
     运行列表
     ============================================================ */

  function runHasSnapshots(run) {
    return !!(run.snapshots && run.snapshots.length);
  }

  function buildRunList() {
    var box = $('replayRuns');
    box.innerHTML = '';
    state.data.runs.forEach(function (run, i) {
      var row = el('div', 'runrow');
      row.setAttribute('data-index', i);

      var cb = document.createElement('input');
      cb.type = 'checkbox';
      cb.checked = (i < 6);
      cb.title = '在下面的曲线图里和别的运行叠在一起对比';
      cb.addEventListener('change', function (e) {
        e.stopPropagation();
        renderCharts();
      });
      cb.setAttribute('data-role', 'chart');
      row.appendChild(cb);

      var pick = el('button', 'runpick');
      pick.type = 'button';
      pick.appendChild(el('b', null, run.label || run.id || ('运行 ' + (i + 1))));
      var meta = (run.problem ? run.problem.name : '') +
        ' ｜ ' + describeRun(run);
      pick.appendChild(el('span', 'runmeta', meta));
      if (!runHasSnapshots(run)) {
        pick.appendChild(el('span', 'tagtag', '只有曲线'));
      }
      pick.addEventListener('click', function () {
        selectPrimary(i);
      });
      row.appendChild(pick);

      box.appendChild(row);
    });
    markPrimary();
  }

  function describeRun(run) {
    var c = run.config || {};
    var n = (run.history || []).length;
    var parts = [];
    if (c.population_size) parts.push('N=' + c.population_size);
    if (c.mutation_rate !== undefined) parts.push('pm=' + c.mutation_rate);
    if (c.crossover_rate !== undefined) parts.push('pc=' + c.crossover_rate);
    if (c.selection) parts.push(c.selection + (c.selection === 'tournament' ? '(k=' + c.tournament_size + ')' : ''));
    if (c.elitism !== undefined) parts.push('elite=' + c.elitism);
    if (c.seed !== undefined) parts.push('seed=' + c.seed);
    parts.push((n ? n - 1 : 0) + ' 代');
    return parts.join(' · ');
  }

  function markPrimary() {
    Array.prototype.forEach.call(document.querySelectorAll('.runrow'), function (row) {
      row.classList.toggle('on', Number(row.getAttribute('data-index')) === state.primary);
    });
  }

  function selectPrimary(i) {
    if (i === state.primary) return;
    state.primary = i;
    state.snapIndex = 0;
    stopPlay();
    markPrimary();
    renderAll();
  }

  function checkedRunIndices() {
    var out = [];
    Array.prototype.forEach.call(document.querySelectorAll('.runrow'), function (row, i) {
      var cb = row.querySelector('input[data-role=chart]');
      if (cb && cb.checked) out.push(Number(row.getAttribute('data-index')));
    });
    return out;
  }

  function primaryRun() {
    if (!state.data) return null;
    return state.data.runs[state.primary] || null;
  }

  /* ============================================================
     时间轴
     ============================================================ */

  function snapshotCount() {
    var run = primaryRun();
    return run && runHasSnapshots(run) ? run.snapshots.length : 0;
  }

  function currentSnapshot() {
    var run = primaryRun();
    if (!run || !runHasSnapshots(run)) return null;
    var i = Math.max(0, Math.min(state.snapIndex, run.snapshots.length - 1));
    return run.snapshots[i];
  }

  function buildScrubber() {
    var range = $('replayRange');
    var n = snapshotCount();
    range.min = 0;
    range.max = Math.max(0, n - 1);
    range.value = Math.min(state.snapIndex, Math.max(0, n - 1));
    range.disabled = n === 0;
    $('replaySnapLabel').textContent = n
      ? ('快照 ' + (state.snapIndex + 1) + ' / ' + n)
      : '这一条没有逐代快照';
    $('btnReplayPlay').disabled = n === 0;
  }

  function setSnapIndex(i) {
    var n = snapshotCount();
    if (!n) return;
    state.snapIndex = Math.max(0, Math.min(i, n - 1));
    renderAll();
  }

  function play() {
    if (!snapshotCount()) return;
    if (state.snapIndex >= snapshotCount() - 1) state.snapIndex = 0;
    state.playing = true;
    updatePlayBtn();
    step();
  }

  function step() {
    if (!state.playing) return;
    var delay = Math.max(60, Math.round(1000 / state.speed));
    state.timer = setTimeout(function () {
      if (!state.playing) return;
      if (state.snapIndex >= snapshotCount() - 1) { stopPlay(); return; }
      state.snapIndex++;
      renderAll();
      step();
    }, delay);
  }

  function stopPlay() {
    state.playing = false;
    if (state.timer) { clearTimeout(state.timer); state.timer = null; }
    updatePlayBtn();
  }

  function updatePlayBtn() {
    var b = $('btnReplayPlay');
    if (!b) return;
    b.textContent = state.playing ? '⏸ 暂停' : '▶ 播放迭代过程';
    b.classList.toggle('on', state.playing);
  }

  /* ============================================================
     渲染
     ============================================================ */

  function renderAll() {
    buildScrubber();
    updatePlayBtn();
    renderView();
    renderReadout();
    renderCharts();
    renderSweep();
  }

  function renderProbCard(run) {
    var box = $('replayProbCard');
    if (!box) return;
    if (!run) { box.innerHTML = ''; box.removeAttribute('data-problem'); return; }
    var key = (run.problem && run.problem.id) || run.id;
    if (box.getAttribute('data-problem') === key) return;
    box.setAttribute('data-problem', key);
    var guides = window.GA_GUIDES || {};
    box.innerHTML = Render.infoHTML(run.problem, guides[run.problem && run.problem.id]);
  }

  function renderNarration(run) {
    var box = $('replayNarration');
    if (!box) return;
    var snap = currentSnapshot();
    if (!run || !snap) { box.textContent = ''; return; }
    var text = Render.narrate(run.problem, snap.population, snap.generation);
    if (box.textContent !== text) box.textContent = text;
  }

  function renderView() {
    var run = primaryRun();
    var canvas = $('replayView');
    if (!run) return;
    renderProbCard(run);
    renderNarration(run);
    var snap = currentSnapshot();

    if (!snap) {
      // 没有快照：退而求其次，把最后的最优个体画出来（画布上会说明只有它一个）
      var pop = [];
      if (run.final_best) {
        pop = [{ genes: run.final_best.genes, fitness: run.final_best.fitness }];
      }
      Render.view(canvas, run.problem, pop, {
        emptyText: '这一条运行没有逐代快照，只有曲线。重跑时把 --snapshots 设成大于 0 即可。'
      });
      return;
    }
    Render.view(canvas, run.problem, snap.population, {
      emptyText: '这一代没有保存种群'
    });
  }

  function historyAt(run, generation) {
    var h = run.history || [];
    if (!h.length) return null;
    if (h[generation] && h[generation].generation === generation) return h[generation];
    for (var i = 0; i < h.length; i++) if (h[i].generation === generation) return h[i];
    return h[h.length - 1];
  }

  function renderReadout() {
    var run = primaryRun();
    var box = $('replayReadout');
    box.innerHTML = '';
    if (!run) return;
    var snap = currentSnapshot();
    var gen = snap ? snap.generation : 0;
    var h = historyAt(run, gen) || { best: NaN, mean: NaN, worst: NaN, diversity: NaN };

    function metric(label, value, cls) {
      var d = el('div', 'metric' + (cls ? ' ' + cls : ''));
      d.appendChild(el('span', 'metric-k', label));
      d.appendChild(el('span', 'metric-v', value));
      return d;
    }
    function num(v) {
      if (v === null || v === undefined || !isFinite(v)) return '—';
      var a = Math.abs(v);
      if (a >= 10000) return v.toExponential(3);
      if (a >= 100) return v.toFixed(2);
      if (a >= 1) return v.toFixed(4);
      return v.toFixed(6);
    }

    box.appendChild(metric('第几代', String(gen), ''));
    box.appendChild(metric('最优适应度', num(h.best), 'good'));
    box.appendChild(metric('平均适应度', num(h.mean)));
    box.appendChild(metric('最差适应度', num(h.worst)));

    var dm = el('div', 'metric wide');
    dm.appendChild(el('span', 'metric-k', '种群多样性'));
    var bar = el('div', 'divbar');
    var fill = el('i');
    var dv = isFinite(h.diversity) ? h.diversity : 0;
    fill.style.width = Math.max(0, Math.min(1, dv)) * 100 + '%';
    fill.style.background = dv < 0.05 ? 'var(--bad)' : dv < 0.2 ? 'var(--warn)' : 'var(--good)';
    bar.appendChild(fill);
    dm.appendChild(bar);
    dm.appendChild(el('span', 'metric-v small', isFinite(dv) ? dv.toFixed(3) : '—'));
    box.appendChild(dm);

    var finalBest = run.final_best ? run.final_best.fitness
      : ((run.history || []).slice(-1)[0] || {}).best;
    var status = el('div', 'readout-status');
    var target = run.problem ? run.problem.target : null;
    if (target !== null && target !== undefined && isFinite(h.best)) {
      status.appendChild(el('span', 'pill n', '距目标 ' + num(Math.abs(target - h.best))));
    }
    status.appendChild(el('span', 'pill', '最终最优 ' + num(finalBest)));
    if (run.elapsed_ms) status.appendChild(el('span', 'muted small', '本次运行 ' + run.elapsed_ms + ' ms'));
    box.appendChild(status);

    var cfg = run.config || {};
    var desc = el('div', 'readout-desc');
    desc.appendChild(el('span', 'metric-k', '这次运行的参数'));
    desc.appendChild(el('code', 'bestdesc',
      'N=' + cfg.population_size + ' pm=' + cfg.mutation_rate +
      ' pc=' + cfg.crossover_rate + ' ' + cfg.selection +
      (cfg.selection === 'tournament' ? '(k=' + cfg.tournament_size + ')' : '') +
      ' elite=' + cfg.elitism + ' seed=' + cfg.seed));
    box.appendChild(desc);
  }

  function renderCharts() {
    if (!state.data) return;
    var indices = checkedRunIndices();
    if (!indices.length) indices = [state.primary];

    var series = [];
    var dseries = [];
    indices.forEach(function (i, k) {
      var run = state.data.runs[i];
      if (!run) return;
      var color = Charts.PALETTE[k % Charts.PALETTE.length];
      var label = run.label || run.id || ('运行 ' + (i + 1));
      series.push({
        name: label, color: color, width: state.primary === i ? 2.4 : 1.6,
        points: (run.history || []).map(function (h) { return [h.generation, h.best]; })
      });
      dseries.push({
        name: label, color: color, width: state.primary === i ? 2.2 : 1.4,
        dash: state.primary === i ? [] : [5, 4],
        points: (run.history || []).map(function (h) { return [h.generation, h.diversity]; })
      });
    });

    var snap = currentSnapshot();
    var marker = snap ? [{ x: snap.generation, label: '第 ' + snap.generation + ' 代', color: Charts.theme().ink4 }] : [];

    /* x 轴固定到这次运行的总代数，这样时间轴走到哪儿一眼就能看出来 */
    var maxGen = 0;
    indices.forEach(function (i) {
      var r = state.data.runs[i];
      var h = (r && r.history) || [];
      if (h.length) maxGen = Math.max(maxGen, h[h.length - 1].generation);
    });

    Charts.line($('replayFitnessChart'), {
      series: series, xLabel: '代数', yLabel: '最优适应度',
      xMin: 0, xMax: maxGen, vLines: marker
    });
    Charts.line($('replayDiversityChart'), {
      series: dseries, xLabel: '代数', yLabel: '多样性', yMin: 0, yMax: 1,
      xMin: 0, xMax: maxGen, vLines: marker
    });
  }

  /* ============================================================
     参数对照表（run.py --sweep 会带上这张表）
     ============================================================ */

  function renderSweep() {
    var box = $('replaySweep');
    box.innerHTML = '';
    var sweep = state.data && state.data.sweep;
    if (!sweep) return;

    box.hidden = false;
    box.appendChild(el('h3', null,
      '参数对照：' + (sweep.param_label || sweep.param) +
      '（每个取值重复 ' + sweep.runs_per_value + ' 次）'));

    var rows = sweep.rows || [];
    if (!rows.length) return;

    var table = el('table');
    var head = el('tr');
    ['取值', '运行次数', '最优适应度', '平均适应度', '最差适应度', '末代多样性', '收敛代数']
      .forEach(function (t) { head.appendChild(el('th', null, t)); });
    table.appendChild(head);

    rows.forEach(function (r) {
      var tr = el('tr');
      function cell(v) { tr.appendChild(el('td', null, v)); }
      cell(String(r.value));
      cell(String(r.runs));
      cell(fmt(r.best));
      cell(fmt(r.mean));
      cell(fmt(r.worst));
      cell(fmt(r.diversity));
      cell(r.generations_to_target === null || r.generations_to_target === undefined
        ? '—' : fmt(r.generations_to_target, 1));
      table.appendChild(tr);
    });
    box.appendChild(table);

    // 如果每个取值都有曲线，顺手把「收敛所需代数 vs 取值」也画出来
    var canvasWrap = el('div', 'chartwrap');
    canvasWrap.appendChild(el('h3', null, '收敛所需代数 vs 参数取值'));
    canvasWrap.appendChild(el('p', 'sub', '柱子越矮说明这个取值收敛越快；缺柱子说明那一组一次都没达到目标。'));
    var canvas = el('canvas', 'cv');
    canvas.id = 'replaySweepChart';
    canvas.style.height = '180px';
    canvasWrap.appendChild(canvas);
    box.appendChild(canvasWrap);

    setTimeout(drawSweepChart, 0);
  }

  function drawSweepChart() {
    var target = $('replaySweepChart');
    var sweep = state.data && state.data.sweep;
    if (!target || !sweep) return;
    var rows = sweep.rows || [];
    Charts.bars(target, {
      values: rows.map(function (r) {
        var g = r.generations_to_target;
        return (g === null || g === undefined) ? 0 : g;
      }),
      labels: rows.map(function (r) { return String(r.value); }),
      yLabel: '代数',
      xLabel: sweep.param_label || sweep.param
    });
  }

  function fmt(v, dec) {
    if (v === null || v === undefined || !isFinite(v)) return '—';
    return Number(v).toFixed(dec === undefined ? 3 : dec);
  }

  /* ============================================================
     界面搭建 / 事件
     ============================================================ */

  function build() {
    $('btnReplayDemo').addEventListener('click', function () {
      stopPlay();
      loadDemo();
    });

    var fileInput = $('replayFile');
    $('btnReplayFile').addEventListener('click', function () { fileInput.click(); });
    fileInput.addEventListener('change', function () {
      var f = fileInput.files && fileInput.files[0];
      if (!f) return;
      stopPlay();
      var fr = new FileReader();
      fr.onload = function () {
        try {
          useData(JSON.parse(fr.result), f.name);
        } catch (e) {
          setStatus('这个文件不是合法的 JSON：' + e.message, 'bad');
        }
      };
      fr.onerror = function () { setStatus('读文件失败。', 'bad'); };
      fr.readAsText(f);
    });

    var range = $('replayRange');
    range.addEventListener('input', function () {
      stopPlay();
      setSnapIndex(Number(range.value));
    });

    $('btnReplayPlay').addEventListener('click', function () {
      state.playing ? stopPlay() : play();
    });
    $('btnReplayPrev').addEventListener('click', function () { stopPlay(); setSnapIndex(state.snapIndex - 1); });
    $('btnReplayNext').addEventListener('click', function () { stopPlay(); setSnapIndex(state.snapIndex + 1); });
    $('btnReplayEnd').addEventListener('click', function () {
      stopPlay();
      setSnapIndex(snapshotCount() - 1);
    });

    var speed = $('replaySpeed');
    speed.addEventListener('input', function () {
      state.speed = Number(speed.value);
      $('replaySpeedVal').textContent = state.speed + ' 帧/秒';
    });
    state.speed = Number(speed.value);
    $('replaySpeedVal').textContent = state.speed + ' 帧/秒';

    // URL 参数：?log=../results/last-run.json
    var m = /[?&]log=([^&]+)/.exec(location.search);
    if (m) {
      loadFromUrl(decodeURIComponent(m[1]));
    } else {
      loadDemo();
    }
  }

  window.GALab.registerTab('replay', {
    boot: function () {
      build();
      state.booted = true;
    },
    resize: function () {
      if (!state.data) return;
      renderView();
      renderCharts();
      drawSweepChart();
    },
    stop: stopPlay
  });
})();
