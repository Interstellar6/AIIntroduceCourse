/* ============================================================
   shell.js —— 标签页 / 主题 / 尺寸变化的调度
   ------------------------------------------------------------
   四个标签页（遗传算法 / 回放我的实验 / 学习率与温度 / 怎么用）
   各自独立，谁也不用知道谁。它们只是到这里登记一下：

       GALab.registerTab('replay', {
         boot:   function () {...},   // 第一次切到这个标签时调用一次
         resize: function () {...},   // 每次切过来 / 窗口变化时调用
         stop:   function () {...}    // 切走时调用（例如暂停动画）
       });

   这样 re-render 的时机、明暗切换的通知、窗口缩放，都只有一份代码。
   ============================================================ */
(function () {
  'use strict';

  var registry = {};
  var themeListeners = [];
  var current = 'ga';
  var TABS = ['ga', 'replay', 'hyper', 'about'];
  var STORE_THEME = 'ga/lab-theme';
  var STORE_TAB = 'ga/lab-tab';

  function $(id) { return document.getElementById(id); }

  function readStore(key, fallback) {
    try {
      var v = localStorage.getItem(key);
      return v === null ? fallback : v;
    } catch (e) { return fallback; }
  }

  function writeStore(key, v) {
    try { localStorage.setItem(key, v); } catch (e) { /* 隐私模式，忽略 */ }
  }

  function activate(name) {
    var api = registry[name];
    if (!api) return;
    if (!api._booted) {
      api._booted = true;
      if (api.boot) api.boot();
    }
    if (api.resize) api.resize();
  }

  function deactivate(name) {
    var api = registry[name];
    if (api && api._booted && api.stop) api.stop();
  }

  function switchTab(name) {
    if (TABS.indexOf(name) < 0) name = 'ga';
    current = name;

    TABS.forEach(function (n) {
      var panel = $('panel-' + n);
      if (panel) panel.hidden = (n !== name);
    });
    Array.prototype.forEach.call(document.querySelectorAll('.tabbtn'), function (b) {
      b.classList.toggle('on', b.getAttribute('data-tab') === name);
    });
    writeStore(STORE_TAB, name);

    TABS.forEach(function (n) { if (n !== name) deactivate(n); });
    activate(name);
  }

  function applyTheme(mode) {
    document.documentElement.setAttribute('data-theme', mode);
    writeStore(STORE_THEME, mode);
    themeListeners.forEach(function (fn) {
      try { fn(mode); } catch (e) { /* 一个监听器出错不该拖垮其它 */ }
    });
  }

  window.GALab = {
    registerTab: function (name, api) { registry[name] = api; },
    switchTab: switchTab,
    currentTab: function () { return current; },
    activate: activate,
    onTheme: function (fn) { themeListeners.push(fn); },
    theme: function () {
      return document.documentElement.getAttribute('data-theme') || 'light';
    }
  };

  /* ---------------- 启动 ---------------- */

  /* 出错了要看得见。白屏 + 一句解释都没有，是最糟糕的体验；
     这里把错误直接贴到页面顶部，学生一眼就知道发生了什么。 */
  function showFatal(msg) {
    var box = document.getElementById('fatalError');
    if (!box) {
      box = document.createElement('div');
      box.id = 'fatalError';
      document.body.insertBefore(box, document.body.firstChild);
    }
    box.hidden = false;
    box.textContent = '页面出错了：' + msg + '　（按 F12 打开控制台可以看到完整堆栈）';
  }

  window.addEventListener('error', function (e) {
    var where = '';
    if (e.filename) {
      var parts = e.filename.split('/');
      where = ' @ ' + parts[parts.length - 1] + (e.lineno ? ':' + e.lineno : '');
    }
    showFatal((e.message || '未知错误') + where);
  });
  window.addEventListener('unhandledrejection', function (e) {
    showFatal('未处理的 Promise 错误：' + (e.reason && e.reason.message ? e.reason.message : e.reason));
  });

  /**
   * 从 URL 里读要打开哪个标签页。优先级：
   *   ① ?tab=replay         —— 老师/文档直接指定
   *   ② ?problem=tsp        —— 从文档站的「打开实验室」按钮进来，
   *                            一定落在互动实验台（哪怕上次看的是回放页）
   *   ③ 上次用过的（localStorage）
   */
  function tabFromUrl() {
    var m = /[?&]tab=([a-z]+)/i.exec(location.search);
    if (m && TABS.indexOf(m[1].toLowerCase()) >= 0) return m[1].toLowerCase();
    if (/[?&]problem=/i.test(location.search)) return 'ga';
    return null;
  }

  /** 没手动选过主题时，跟随系统的深浅色 */
  function preferredTheme() {
    try {
      if (window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches) return 'dark';
    } catch (e) { /* 老浏览器，忽略 */ }
    return 'light';
  }

  /** ?theme=dark 可以直接指定，方便做课件截图 */
  function themeFromUrl() {
    var m = /[?&]theme=(light|dark)/i.exec(location.search);
    return m ? m[1].toLowerCase() : null;
  }

  function boot() {
    applyTheme(themeFromUrl() || readStore(STORE_THEME, preferredTheme()));

    Array.prototype.forEach.call(document.querySelectorAll('.tabbtn'), function (b) {
      b.addEventListener('click', function () { switchTab(b.getAttribute('data-tab')); });
    });

    var themeBtn = $('themeBtn');
    if (themeBtn) {
      themeBtn.addEventListener('click', function () {
        applyTheme(window.GALab.theme() === 'dark' ? 'light' : 'dark');
      });
    }

    var resizeTimer = 0;
    window.addEventListener('resize', function () {
      clearTimeout(resizeTimer);
      resizeTimer = setTimeout(function () {
        var api = registry[current];
        if (api && api.resize) api.resize();
      }, 150);
    });

    /* 全局快捷键只在「遗传算法」页生效，由 app.js 自己判断 */
    switchTab(tabFromUrl() || readStore(STORE_TAB, 'ga'));
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})();
