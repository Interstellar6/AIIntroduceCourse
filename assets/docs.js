/* ============================================================
   人工智能导论 · 实操手册
   页面外壳由本脚本渲染，改导航只需改下面的 NAV。
   ============================================================ */
(function () {
  'use strict';

  /* ---------------- 导航（加页面 = 在这里加一行） ----------------
     编号规则：第 1 章用 1.x，第 2 章用 2.x。前面的分组没有 n，
     侧栏会留一个空位把文字对齐。                                    */

  var NAV = [
    { group: '开始', items: [
      { f: 'index.html',              t: '这份手册怎么用' },
      { f: 'ch1-llm/c-vibe.html',     t: '先说说 vibe coding' }
    ]},
    { ch: 1, group: '第 1 章 · 大模型与智能体 · 原理', items: [
      { f: 'ch1-llm/c-agent.html',      n: '1.1',  t: '模型与 Agent' },
      { f: 'ch1-llm/c-prompt.html',     n: '1.2',  t: '怎么跟 Agent 说话' },
      { f: 'ch1-llm/c-session.html',    n: '1.3',  t: '会话与上下文' },
      { f: 'ch1-llm/c-paradigms.html',  n: '1.4',  t: '三种经典范式' },
      { f: 'ch1-llm/c-loop.html',       n: '1.5',  t: 'Agent 循环' },
      { f: 'ch1-llm/c-harness.html',    n: '1.6',  t: 'Harness：模型怎么变成产品' },
      { f: 'ch1-llm/c-skills.html',     n: '1.7',  t: '怎么用 Skill' },
      { f: 'ch1-llm/c-tools.html',      n: '1.8',  t: '工具地图与怎么选' }
    ]},
    { ch: 1, group: '第 1 章 · 大模型与智能体 · 动手', items: [
      { f: 'ch1-llm/api.html',          n: '1.9',  t: '拿到你的 API Key' },
      { f: 'ch1-llm/node.html',         n: '1.10', t: '安装 Node.js' },
      { f: 'ch1-llm/dsh.html',          n: '1.11', t: 'DeepSeek Harness' },
      { f: 'ch1-llm/claude-code.html',  n: '1.12', t: 'Claude Code' },
      { f: 'ch1-llm/codex.html',        n: '1.13', t: 'Codex' },
      { f: 'ch1-llm/cc-switch.html',    n: '1.14', t: 'cc-switch' }
    ]},
    { ch: 2, group: '第 2 章 · 遗传算法', items: [
      { f: 'ch2-ga/index.html',         n: '2.1',  t: '遗传算法求解 TSP · 课堂任务' }
    ]},
    { ch: 3, group: '第 3 章 · 图搜索与问题求解', items: [
      { f: 'ch3-search/theory.html',    n: '3.1',  t: '原理与扩展' },
      { f: 'ch3-search/index.html',     n: '3.2',  t: '搜索可视化器' }
    ]},
    { ch: 4, group: '第 4 章 · 知识表达与推理', items: [
      { f: 'ch4-kr/index.html',         n: '4.1',  t: '实验说明 · 知识建模' },
      { f: 'ch4-kr/playground.html',    n: '4.2',  t: '贝叶斯网络 / 决策树 playground' }
    ]},
    { group: '其他', items: [
      { f: 'misc/relay.html',           t: '想用别的模型' },
      { f: 'misc/tasks.html',           t: '练习任务' }
    ]},
    { group: '帮助', items: [
      { f: 'misc/help.html',            t: '排错 · 术语 · 速查' }
    ]}
  ];
  var FLAT = [];
  NAV.forEach(function (g) { g.items.forEach(function (it) { FLAT.push(it); }); });

  /* 当前是哪个页面。
     注意：Cloudflare 的 assets 用 auto-trailing-slash，会把 /c-loop.html 307 跳到 /c-loop，
     所以 location 最后一段可能没有 .html，必须归一化后再跟 NAV 比对，
     否则 curIdx 会变成 -1 —— 侧栏就没有当前项高亮，上下页按钮也会双双变空。 */
  var here = (function (path) {
    var last = decodeURIComponent(path.split('/').pop() || '');
    last = last.replace(/\.html?$/i, '');
    return last ? last + '.html' : 'index.html';
  })(location.pathname);
  /* NAV 里的 f 是「从站点根算起」的路径（第 2 章在 ga/ 下）。
     全站文件名唯一，所以先用文件名定位当前项，再由它推出：
       ROOT   从当前页回到站点根的相对前缀（'' 或 '../'）
       curCh  当前页属于哪一章（null = 不限，显示全部导航） */
  /* 注意：根目录、ga/、search/ 下都有 index.html，只比文件名会全部命中最后一个。
     改成「用当前路径的后缀去匹配 NAV 里的相对路径」，并取最后一个匹配项
     （index.html 的条目在前，ga/index.html、search/index.html 在后，所以更具体的会赢）。 */
  var locStem = decodeURIComponent(location.pathname).replace(/\.html?$/i, '');
  var curIdx = -1;
  FLAT.forEach(function (it, i) {
    var f = it.f.replace(/\.html$/i, '');
    if (locStem === f || locStem.slice(-(f.length + 1)) === '/' + f) curIdx = i;
  });
  var cur = curIdx >= 0 ? FLAT[curIdx] : FLAT[0];
  var ROOT = '';
  if (curIdx >= 0) {
    var segs = FLAT[curIdx].f.split('/');
    ROOT = new Array(segs.length).join('../');
  }
  function url(f) { return ROOT + f; }
  var curCh = null;
  if (curIdx >= 0) {
    NAV.forEach(function (g) {
      if (g.ch && g.items.indexOf(FLAT[curIdx]) >= 0) curCh = g.ch;
    });
  }

  /* ---------------- 工具 ---------------- */

  function el(tag, cls, html) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (html != null) e.innerHTML = html;
    return e;
  }
  function store(k, v) {
    try { if (v === undefined) return localStorage.getItem(k); localStorage.setItem(k, v); }
    catch (e) { return null; }
  }
  function toast(msg) {
    var t = document.getElementById('docs-toast');
    if (!t) { t = el('div', ''); t.id = 'docs-toast';
      t.style.cssText = 'position:fixed;left:50%;bottom:26px;transform:translateX(-50%);' +
        'background:rgba(16,21,39,.94);color:#fff;padding:9px 16px;border-radius:10px;' +
        'font:600 13.5px/1 var(--font);z-index:99;opacity:0;transition:opacity .2s;pointer-events:none';
      document.body.appendChild(t); }
    t.textContent = msg; t.style.opacity = '1';
    clearTimeout(t._h); t._h = setTimeout(function () { t.style.opacity = '0'; }, 1600);
  }

  /* ---------------- 明暗 ---------------- */

  function applyTheme(v) { document.documentElement.setAttribute('data-theme', v); store('docs-theme', v); }

  /* ---------------- 操作系统 ---------------- */

  function guessOS() {
    var ua = (navigator.userAgent || '') + ' ' + (navigator.platform || '');
    return /Win/i.test(ua) ? 'win' : 'mac';
  }
  function applyOS(v) {
    document.documentElement.setAttribute('data-os', v);
    store('docs-os', v);
    document.querySelectorAll('[data-set-os]').forEach(function (b) {
      b.classList.toggle('on', b.getAttribute('data-set-os') === v);
    });
  }

  /* ---------------- 侧栏 ---------------- */

  /* ---------------- 手机端：目录抽屉 ---------------- */

  /* 窄屏下侧栏变成浮层。加一层遮罩，点遮罩或按 Esc 都能关掉，
     否则手指划到正文却还在抽屉里，只能再点一次「目录」。 */
  function setNav(open) {
    var sb = document.getElementById('sidebar');
    if (!sb) return;
    sb.classList.toggle('open', open);
    document.body.classList.toggle('nav-open', open);
    var mb = document.getElementById('menubtn');
    if (mb) mb.setAttribute('aria-expanded', open ? 'true' : 'false');
    var bd = document.getElementById('navbackdrop');
    if (open && !bd) {
      bd = el('div'); bd.id = 'navbackdrop';
      bd.addEventListener('click', function () { setNav(false); });
      document.body.appendChild(bd);
    }
    if (bd) bd.hidden = !open;
  }

  /* ---------------- 窄屏：宽表 / 大图的可滑动提示 ---------------- */

  /* 那些图是按 600px 画的，手机上必须横向滑才看得清（缩到 390px 字就糊了）。
     但「能滑」这件事本身没有提示，很多人以为内容被截断了 —— 溢出时才加一行字。 */
  function buildScrollHints() {
    ['.fig', '.tw'].forEach(function (sel) {
      Array.prototype.forEach.call(document.querySelectorAll(sel), function (box) {
        var need = box.scrollWidth > box.clientWidth + 2;
        var prev = box.previousElementSibling;
        var has = prev && prev.classList && prev.classList.contains('scrollhint');
        if (need && !has) {
          var h = el('div', 'scrollhint', '← 左右滑动看完整内容 →');
          box.parentNode.insertBefore(h, box);
        } else if (!need && has) {
          prev.remove();
        }
      });
    });
  }

  var hintTimer = 0;
  window.addEventListener('resize', function () {
    clearTimeout(hintTimer);
    hintTimer = setTimeout(buildScrollHints, 180);
  });
  window.addEventListener('orientationchange', function () { setTimeout(buildScrollHints, 320); });

  /* ---------------- 侧栏分组：可折叠 ----------------
     七个分组（开始 / 第 1 章原理 / 第 1 章动手 / 第 2 章原理 / 第 2 章动手 /
     其他 / 帮助）默认全部展开，点分组标题就能收起来；收起状态存在本机。
     当前页所在的分组永远强制展开，免得学生找不到自己在哪。 */

  var STORE_COLLAPSED = 'docs-nav-collapsed';

  function readCollapsed() {
    try {
      var raw = localStorage.getItem(STORE_COLLAPSED);
      var arr = raw ? JSON.parse(raw) : [];
      return Object.prototype.toString.call(arr) === '[object Array]' ? arr : [];
    } catch (e) { return []; }
  }

  function writeCollapsed(list) {
    try { localStorage.setItem(STORE_COLLAPSED, JSON.stringify(list)); } catch (e) {}
  }

  function buildSidebar() {
    var sb = document.getElementById('sidebar');
    if (!sb) return;
    var collapsed = readCollapsed();

    var h = '<div class="navtop">' +
              '<button type="button" class="navtoggle" data-nav="expand">全部展开</button>' +
              '<button type="button" class="navtoggle" data-nav="collapse">全部折叠</button>' +
            '</div>' +
            '<a class="brand" href="' + url('index.html') + '"><b>人工智能导论 · 实操手册</b>' +
            '<span>从大模型到知识表达</span></a><nav>';

    NAV.forEach(function (g, gi) {
      // 当前页所属章节之外的组不渲染（第一章的 14 条不再混进第 2 章的侧栏）
      if (curCh && g.ch && g.ch !== curCh) return;
      // 当前页在不在这组里？在的话强制展开
      var holdsCurrent = g.items.some(function (it) { return it.f === here; });
      var isCollapsed = !holdsCurrent && collapsed.indexOf(g.group) >= 0;

      h += '<div class="grp' + (isCollapsed ? ' collapsed' : '') + '" data-group="' + gi + '"' +
           ' role="button" tabindex="0" aria-expanded="' + (isCollapsed ? 'false' : 'true') + '">' +
           '<span class="caret" aria-hidden="true">▾</span>' +
           '<span class="gt">' + g.group + '</span></div>';

      h += '<div class="gitems"' + (isCollapsed ? ' hidden' : '') + '>';
      g.items.forEach(function (it) {
        // 没编号的条目也渲染一个空的 .num，这样文字左边界仍然对齐
        h += '<a href="' + url(it.f) + '"' + (it.f === here ? ' class="on"' : '') + '>' +
             '<span class="num' + (it.n ? '' : ' empty') + '">' + (it.n || '') + '</span>' +
             '<span>' + it.t + '</span></a>';
      });
      h += '</div>';
    });

    /* 跨章入口：本页侧栏只显示本章，其余章节在这里列出 */
    if (curCh) {
      var others = [];
      NAV.forEach(function (g) { if (g.ch && g.ch !== curCh && g.items[0]) others.push(g); });
      var seen = {};
      others = others.filter(function (g) { if (seen[g.ch]) return false; seen[g.ch] = 1; return true; });
      if (others.length) {
        h += '<div class="chswitch-wrap">';
        others.forEach(function (g) {
          h += '<div class="grp chswitch" data-href="' + url(g.items[0].f) + '"' +
               ' role="button" tabindex="0"><span class="gt">' + g.group.replace(' · ', ' · ').split(' · 动手')[0] +
               '</span><span class="caret" aria-hidden="true">→</span></div>';
        });
        h += '</div>';
      }
    }

    sb.innerHTML = h + '</nav>';

    /* --- 折叠交互 --- */
    function apply(group, on) {
      var grp = sb.querySelector('.grp[data-group="' + group + '"]');
      var items = grp && grp.nextElementSibling;
      if (!grp || !items) return;
      grp.classList.toggle('collapsed', on);
      grp.setAttribute('aria-expanded', on ? 'false' : 'true');
      items.hidden = on;
    }

    Array.prototype.forEach.call(sb.querySelectorAll('.grp'), function (grp) {
      // 跨章入口：不是折叠组，点一下跳过去
      if (grp.classList.contains('chswitch')) {
        var go = function () { location.href = grp.getAttribute('data-href'); };
        grp.addEventListener('click', go);
        grp.addEventListener('keydown', function (e) {
          if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); go(); }
        });
        return;
      }
      var name = NAV[Number(grp.getAttribute('data-group'))].group;
      function toggle() {
        var on = !grp.classList.contains('collapsed');
        apply(grp.getAttribute('data-group'), on);
        var list = readCollapsed();
        var i = list.indexOf(name);
        if (on && i < 0) list.push(name);
        if (!on && i >= 0) list.splice(i, 1);
        writeCollapsed(list);
      }
      grp.addEventListener('click', toggle);
      grp.addEventListener('keydown', function (e) {
        if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); toggle(); }
      });
    });

    Array.prototype.forEach.call(sb.querySelectorAll('[data-nav]'), function (b) {
      b.addEventListener('click', function () {
        var on = b.getAttribute('data-nav') === 'collapse';
        Array.prototype.forEach.call(sb.querySelectorAll('.grp[data-group]'), function (grp) {
          apply(grp.getAttribute('data-group'), on);
        });
        writeCollapsed(on ? NAV.map(function (g) { return g.group; }) : []);
      });
    });
  }

  /* ---------------- 顶栏 ---------------- */

  function buildTopbar() {
    var tb = document.getElementById('topbar');
    if (!tb) return;
    tb.innerHTML =
      '<button class="iconbtn" id="menubtn" aria-label="目录">☰ 目录</button>' +
      '<div class="crumb">人工智能导论 <span class="muted">/</span> <b>' + cur.t + '</b></div>' +
      '<div class="spacer"></div>' +
      '<div class="os-switch" role="group" aria-label="切换操作系统">' +
        '<button data-set-os="mac"><span class="full">macOS / Linux</span><span class="short">Mac</span></button>' +
        '<button data-set-os="win"><span class="full">Windows</span><span class="short">Win</span></button>' +
      '</div>' +
      '<button class="iconbtn" id="themebtn" title="切换明暗">◐</button>';

    tb.querySelectorAll('[data-set-os]').forEach(function (b) {
      b.addEventListener('click', function () {
        applyOS(b.getAttribute('data-set-os'));
        toast(b.getAttribute('data-set-os') === 'win' ? '已切换为 Windows 命令' : '已切换为 macOS / Linux 命令');
      });
    });
    var mb = document.getElementById('menubtn');
    if (mb) {
      mb.setAttribute('aria-expanded', 'false');
      mb.addEventListener('click', function () {
        var sb = document.getElementById('sidebar');
        setNav(!(sb && sb.classList.contains('open')));
      });
    }
    var tb2 = document.getElementById('themebtn');
    if (tb2) tb2.addEventListener('click', function () {
      applyTheme(document.documentElement.getAttribute('data-theme') === 'dark' ? 'light' : 'dark');
    });
  }

  /* ---------------- 正文标题锚点 + 右侧目录 ---------------- */

  /* ---------------- 正文标题锚点 + 右侧目录 ----------------
     右侧目录可以只显示 h2（「只看大标题」），也可以展开到 h3。
     像 2.8 作业页那种有四十来个标题的页面，默认收起小节，不然目录本身
     就比正文还长。状态记在本机。 */

  var STORE_TOC = 'docs-toc-detail';

  function buildTOC() {
    var art = document.querySelector('article');
    if (!art) return;
    var hs = art.querySelectorAll('h2, h3');
    if (hs.length < 2) return;
    document.body.classList.add('has-toc');

    var list = [];
    hs.forEach(function (h, i) {
      if (!h.id) h.id = 'sec-' + (i + 1);
      var a = el('a', 'anchor', '#');
      a.href = '#' + h.id;
      h.appendChild(a);
      list.push(h);
    });

    var toc = document.getElementById('toc');
    if (!toc) return;
    var subCount = list.filter(function (x) { return x.tagName === 'H3'; }).length;

    var h = '<div class="h"><span>本页内容</span>' +
            (subCount ? '<button type="button" class="tocbtn" id="tocbtn"></button>' : '') +
            '</div>';
    list.forEach(function (x) {
      h += '<a href="#' + x.id + '"' + (x.tagName === 'H3' ? ' class="lv3"' : '') + '>' +
           x.textContent.replace(/#$/, '') + '</a>';
    });
    toc.innerHTML = h;

    /* 小节多的时候默认只显示大标题 */
    var stored = store(STORE_TOC);
    var showSub = stored === null ? (subCount <= 16) : stored === '1';
    var btn = document.getElementById('tocbtn');
    function applyToc() {
      toc.classList.toggle('compact', !showSub);
      if (btn) btn.textContent = showSub ? '只看大标题' : '显示小节';
    }
    if (btn) {
      btn.addEventListener('click', function () {
        showSub = !showSub;
        store(STORE_TOC, showSub ? '1' : '0');
        applyToc();
      });
    }
    applyToc();

    var links = toc.querySelectorAll('a');
    function spy() {
      var y = window.scrollY + 96, best = 0;
      list.forEach(function (x, i) { if (x.offsetTop <= y) best = i; });
      links.forEach(function (l, i) { l.classList.toggle('on', i === best); });
    }
    var tick = false;
    window.addEventListener('scroll', function () {
      if (tick) return; tick = true;
      requestAnimationFrame(function () { spy(); tick = false; });
    }, { passive: true });
    spy();
  }

  /* ---------------- 代码块复制 ---------------- */

  function buildCopy() {
    document.querySelectorAll('pre').forEach(function (pre) {
      // 页面里可能已经手写了 .codeblock 包裹层，两种写法都要能处理
      var box;
      if (pre.parentNode && pre.parentNode.classList && pre.parentNode.classList.contains('codeblock')) {
        box = pre.parentNode;
      } else {
        box = el('div', 'codeblock');
        pre.parentNode.insertBefore(box, pre);
        box.appendChild(pre);
      }
      if (box.querySelector('.copy')) return;

      var lang = pre.getAttribute('data-lang');
      var codeEl = pre.querySelector('code');
      if (!lang && codeEl) lang = codeEl.getAttribute('data-lang');
      if (lang) {
        if (!box.querySelector('.lang')) box.appendChild(el('span', 'lang', lang));
      } else {
        pre.classList.add('nohead');
      }

      var btn = el('button', 'copy', '复制');
      btn.type = 'button';
      box.appendChild(btn);

      btn.addEventListener('click', function () {
        var text = pre.innerText.replace(/\n$/, '');
        var done = function () {
          btn.textContent = '已复制'; btn.classList.add('done');
          setTimeout(function () { btn.textContent = '复制'; btn.classList.remove('done'); }, 1400);
        };
        if (navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard.writeText(text).then(done, function () { fallback(text, done); });
        } else { fallback(text, done); }
      });
    });

    function fallback(text, done) {
      var ta = document.createElement('textarea');
      ta.value = text;
      ta.style.cssText = 'position:fixed;top:-1000px;left:0;opacity:0';
      document.body.appendChild(ta);
      ta.select();
      try { document.execCommand('copy'); done(); }
      catch (e) { toast('复制失败，请手动选中复制'); }
      document.body.removeChild(ta);
    }
  }

  /* ---------------- 勾选清单（进度会被记住） ---------------- */

  function buildChecklist() {
    var lists = document.querySelectorAll('.checklist');
    if (!lists.length) return;

    lists.forEach(function (ul, li) {
      ul.querySelectorAll('li').forEach(function (item, ii) {
        var key = 'docs-check:' + here + ':' + li + ':' + ii;
        var cb = item.querySelector('input[type=checkbox]');
        var lab = item.querySelector('label');
        if (!cb) {
          var txt = item.innerHTML;
          cb = el('input'); cb.type = 'checkbox';
          lab = el('label', '', txt);
          item.innerHTML = ''; item.appendChild(cb); item.appendChild(lab);
        }
        var id = lab && lab.getAttribute('for');
        if (id) cb.id = id;
        if (store(key) === '1') cb.checked = true;
        cb.addEventListener('change', function () {
          store(key, cb.checked ? '1' : '0');
          updateCount(ul);
        });
      });
      updateCount(ul);
    });

    function updateCount(ul) {
      var all = ul.querySelectorAll('input[type=checkbox]');
      var on = ul.querySelectorAll('input[type=checkbox]:checked').length;
      var c = ul.nextElementSibling;
      if (!c || !c.classList.contains('done-count')) {
        c = el('div', 'done-count'); ul.parentNode.insertBefore(c, ul.nextSibling);
      }
      c.textContent = on === all.length && all.length
        ? '✓ 全部完成（' + all.length + '/' + all.length + '）'
        : '已完成 ' + on + ' / ' + all.length + ' —— 勾选状态会保存在本机浏览器里';
    }
  }

  /* ---------------- 上下页 ---------------- */

  function buildPager() {
    var p = document.getElementById('pager');
    if (!p) return;
    var prev = curIdx > 0 ? FLAT[curIdx - 1] : null;
    var next = curIdx >= 0 && curIdx < FLAT.length - 1 ? FLAT[curIdx + 1] : null;
    p.innerHTML =
      (prev ? '<a href="' + url(prev.f) + '"><span class="lbl">← 上一页</span><span class="ttl">' + prev.t + '</span></a>'
            : '<span class="empty"></span>') +
      (next ? '<a class="next" href="' + url(next.f) + '"><span class="lbl">下一页 →</span><span class="ttl">' + next.t + '</span></a>'
            : '<span class="empty"></span>');
  }

  /* ---------------- 初始化 ---------------- */

  applyTheme(store('docs-theme') || 'light');
  // 可用 ?os=win / ?os=mac 直接指定并记住，方便把链接发给不同系统的同学
  var m = /[?&]os=(mac|win)/i.exec(location.search);
  applyOS(m ? m[1].toLowerCase() : (store('docs-os') || guessOS()));
  buildSidebar();
  buildTopbar();
  buildTOC();
  buildCopy();
  buildChecklist();
  buildPager();
  buildScrollHints();

  // 页面标题补全
  if (cur && document.title.indexOf('·') < 0) {
    document.title = cur.t + ' · 人工智能导论实操手册';
  }

  /* ---------------- 角落桌宠（可选，延迟加载） ----------------
     素材与核心逻辑来自 dsh-pet（MIT）：https://github.com/PC2005-cloud/dsh-pet
     只在桌面端加载，且等页面空闲之后再拉，不拖慢首屏。 */
  (function loadPet() {
    if (window.innerWidth < 900) return;
    var self = (document.currentScript && document.currentScript.src) || location.href;
    var base;
    try { base = new URL('pet/', self).href; } catch (e) { base = 'assets/pet/'; }

    function attach() {
      window.__PET_ASSET_BASE__ = base + 'webm/';
      var core = document.createElement('script');
      core.src = base + 'deskpet.js';
      core.onload = function () {
        var boot = document.createElement('script');
        boot.src = base + 'pet.js';
        boot.setAttribute('data-pet-base', base);
        document.body.appendChild(boot);
      };
      document.body.appendChild(core);
    }

    if ('requestIdleCallback' in window) {
      requestIdleCallback(attach, { timeout: 2500 });
    } else {
      window.addEventListener('load', function () { setTimeout(attach, 800); });
    }
  })();

  // 点击正文里的锚点后关掉移动端菜单
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape') setNav(false);
  });

  document.addEventListener('click', function (e) {
    var a = e.target.closest && e.target.closest('a[href^="#"]');
    if (a && window.innerWidth <= 860) {
      var sb = document.getElementById('sidebar');
      if (sb) sb.classList.remove('open');
    }
  });
})();
