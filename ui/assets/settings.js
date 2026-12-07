/* ==========================================================================
   RC 搞机工具箱 · settings.js
   右侧设置抽屉：主题、液态玻璃（开关+强度）、背景（虚化/亮度/压暗）、动效。
   全部写进 localStorage，刷新后还在；所有可调项都是 CSS 变量，改完立刻生效。
   ========================================================================== */
(function () {
  'use strict';

  var KEY = 'rc2.ui2';

  var DEF = {
    theme: 'system',   // system | light | dark
    glass: 1,          // 液态玻璃 开/关
    frost: 16,         // 玻璃磨砂 px
    thick: 78,         // 玻璃厚度（面板不透明度 %）
    wpBlur: 6,         // 背景虚化 px
    wpBright: 1.06,    // 背景亮度
    wpDim: 56,
    radius: 16,        // 圆角 px
    motion: 1          // 动效 开/关
  };

  var cur = {};
  var root = document.documentElement;

  function load() {
    var s = {};
    try { s = JSON.parse(localStorage.getItem(KEY) || '{}') || {}; } catch (e) { s = {}; }
    cur = {};
    for (var k in DEF) { cur[k] = (k in s) ? s[k] : DEF[k]; }
  }
  function save() { try { localStorage.setItem(KEY, JSON.stringify(cur)); } catch (e) {} }

  function sysTheme() {
    try { return window.matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark'; }
    catch (e) { return 'dark'; }
  }

  function apply() {
    // 主题
    var t = cur.theme === 'system' ? sysTheme() : cur.theme;
    root.setAttribute('data-theme', t);
    try { localStorage.setItem('rc2.theme', cur.theme === 'system' ? '' : cur.theme); } catch (e) {}

    // 玻璃
    root.classList.toggle('lg-off', !cur.glass);
    root.style.setProperty('--lg-blur', cur.frost + 'px');
    var a = cur.thick / 100;
    root.style.setProperty('--glass-a', a.toFixed(2));
    root.style.setProperty('--glass-a2', Math.max(0, a - 0.14).toFixed(2));

    // 圆角
    var rr = parseInt(cur.radius, 10) || 16;
    root.style.setProperty('--r-card', rr + 'px');
    root.style.setProperty('--r-mid', Math.max(6, rr - 4) + 'px');
    root.style.setProperty('--r-ctl', Math.max(5, rr - 6) + 'px');

    // 背景
    root.style.setProperty('--wp-blur', cur.wpBlur + 'px');
    root.style.setProperty('--wp-bright', cur.wpBright.toFixed(2));
    root.style.setProperty('--wp-sat', (1 + (cur.wpBright - 1) * 0.5).toFixed(3));
    root.style.setProperty('--wp-dim-a', (cur.wpDim * 0.45).toFixed(1) + '%');
    root.style.setProperty('--wp-dim-b', (cur.wpDim * 0.75).toFixed(1) + '%');
    root.style.setProperty('--wp-dim-c', cur.wpDim.toFixed(1) + '%');

    // 动效
    root.classList.toggle('motion-off', !cur.motion);
  }

  /* ---------------- 抽屉 UI ---------------- */

  function el(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) { e.className = cls; }
    if (text != null) { e.textContent = text; }
    return e;
  }

  function rowSwitch(label, sub, get, set) {
    var r = el('div', 'row');
    var l = el('div', 'rl');
    l.appendChild(el('b', '', label));
    if (sub) { l.appendChild(el('i', '', sub)); }
    var sw = el('div', 'sw' + (get() ? ' on' : ''));
    sw.setAttribute('role', 'switch');
    sw.tabIndex = 0;
    function flip() {
      set(!get());
      sw.classList.toggle('on', !!get());
      apply(); save();
    }
    sw.onclick = flip;
    sw.onkeydown = function (e) { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); flip(); } };
    r.appendChild(l); r.appendChild(sw);
    return r;
  }

  function rowSeg(label, sub, options, get, set) {
    var r = el('div', 'row');
    var l = el('div', 'rl');
    l.appendChild(el('b', '', label));
    if (sub) { l.appendChild(el('i', '', sub)); }
    var seg = el('div', 'seg');
    options.forEach(function (o) {
      var b = el('button', get() === o.v ? 'on' : '', o.t);
      b.onclick = function () {
        set(o.v);
        Array.prototype.forEach.call(seg.children, function (c) { c.classList.remove('on'); });
        b.classList.add('on');
        apply(); save();
      };
      seg.appendChild(b);
    });
    r.appendChild(l); r.appendChild(seg);
    return r;
  }

  function rowSlider(label, sub, min, max, step, get, set, fmt) {
    var wrap = el('div');
    var r = el('div', 'row');
    var l = el('div', 'rl');
    l.appendChild(el('b', '', label));
    if (sub) { l.appendChild(el('i', '', sub)); }
    var v = el('div', 'v', fmt ? fmt(get()) : String(get()));
    r.appendChild(l); r.appendChild(v);

    var sl = el('div', 'sl');
    var input = document.createElement('input');
    input.type = 'range'; input.min = min; input.max = max; input.step = step; input.value = get();
    function paint() {
      var p = (input.value - min) / (max - min) * 100;
      input.style.setProperty('--fill', p.toFixed(1) + '%');
      v.textContent = fmt ? fmt(parseFloat(input.value)) : input.value;
    }
    input.oninput = function () {
      set(parseFloat(input.value));
      paint(); apply(); save();
    };
    paint();
    sl.appendChild(input);
    wrap.appendChild(r); wrap.appendChild(sl);
    return wrap;
  }

  function build() {
    var mask = el('div', 'sheet-mask');
    var sheet = el('aside', 'sheet');
    sheet.id = 'rcSheet';

    var head = el('div', 'sheet-head');
    head.appendChild(el('h2', '', '外观设置'));
    var cls = el('button', 'sheet-close');
    cls.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" ' +
      'stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg>';
    cls.setAttribute('aria-label', '关闭');
    head.appendChild(cls);
    sheet.appendChild(head);

    var body = el('div', 'sheet-body');

    body.appendChild(el('div', 'sec-title', '主题'));
    body.appendChild(rowSeg('颜色模式', '浅色 / 深色，也可以跟着系统走', [
      { t: '跟随系统', v: 'system' }, { t: '浅色', v: 'light' }, { t: '深色', v: 'dark' }
    ], function () { return cur.theme; }, function (v) { cur.theme = v; }));

    body.appendChild(el('div', 'sec-title', '液态玻璃'));
    body.appendChild(rowSwitch('液态玻璃', '面板透出背景并带边缘折射，关掉就是纯色面板',
      function () { return !!cur.glass; }, function (v) { cur.glass = v ? 1 : 0; }));
    body.appendChild(rowSlider('磨砂强度', '越大越糊，太大会把折射吃掉', 0, 40, 1,
      function () { return cur.frost; }, function (v) { cur.frost = v; }, function (v) { return v + ' px'; }));
    body.appendChild(rowSlider('玻璃厚度', '面板的不透明度，越高字越清楚', 40, 100, 1,
      function () { return cur.thick; }, function (v) { cur.thick = v; }, function (v) { return v + '%'; }));
    body.appendChild(rowSlider('圆角大小', '卡片、按钮、输入框一起变', 6, 24, 1,
      function () { return cur.radius; }, function (v) { cur.radius = v; }, function (v) { return v + ' px'; }));

    body.appendChild(el('div', 'sec-title', '背景'));
    body.appendChild(rowSlider('背景虚化', '默认 0，不模糊；想要氛围感再往上加', 0, 30, 1,
      function () { return cur.wpBlur; }, function (v) { cur.wpBlur = v; }, function (v) { return v + ' px'; }));
    body.appendChild(rowSlider('背景亮度', '', 0.5, 1.6, 0.02,
      function () { return cur.wpBright; }, function (v) { cur.wpBright = v; }, function (v) { return v.toFixed(2) + '×'; }));
    body.appendChild(rowSlider('背景压暗', '给正文让出对比度', 0, 80, 1,
      function () { return cur.wpDim; }, function (v) { cur.wpDim = v; }, function (v) { return v + '%'; }));

    body.appendChild(el('div', 'sec-title', '动效'));
    body.appendChild(rowSwitch('界面动画', '切页、悬停、按压、数值滚动', function () { return !!cur.motion; },
      function (v) { cur.motion = v ? 1 : 0; }));

    sheet.appendChild(body);

    var foot = el('div', 'sheet-foot');
    var rst = el('button', 'btn ghost', '恢复默认');
    rst.onclick = function () {
      cur = {};
      for (var k in DEF) { cur[k] = DEF[k]; }
      apply(); save();
      document.getElementById('rcSheet').remove();
      document.querySelector('.sheet-mask').remove();
      var b = document.getElementById('btnSet');
      if (b) { b.classList.remove('on'); }
      open(false);
    };
    foot.appendChild(rst);
    sheet.appendChild(foot);

    document.body.appendChild(mask);
    document.body.appendChild(sheet);

    mask.onclick = function () { open(false); };
    cls.onclick = function () { open(false); };
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && sheet.classList.contains('open')) { open(false); }
    });
    return sheet;
  }

  var sheetEl = null, maskEl = null;

  function open(on) {
    if (!sheetEl) { sheetEl = document.getElementById('rcSheet'); }
    if (!maskEl) { maskEl = document.querySelector('.sheet-mask'); }
    if (!sheetEl) { return; }
    sheetEl.classList.toggle('open', !!on);
    if (maskEl) { maskEl.classList.toggle('on', !!on); }
    var b = document.getElementById('btnSet');
    if (b) { b.classList.toggle('on', !!on); }
  }

  function mountButton() {
    var right = document.querySelector('.tb-right');
    if (!right || document.getElementById('btnSet')) { return; }
    var b = document.createElement('button');
    b.className = 'setbtn';
    b.id = 'btnSet';
    b.title = '外观设置';
    b.setAttribute('aria-label', '外观设置');
    b.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" ' +
      'stroke-linecap="round" stroke-linejoin="round">' +
      '<path d="M4 7h9M17 7h3M4 12h4M12 12h8M4 17h11M19 17h1"/>' +
      '<circle cx="15" cy="7" r="1.9"/><circle cx="9.5" cy="12" r="1.9"/><circle cx="17" cy="17" r="1.9"/></svg>' +
      '<span class="setbtn-t">外观</span>';
    b.onclick = function () { open(!(document.getElementById('rcSheet') || {}).classList || !document.getElementById('rcSheet').classList.contains('open')); };
    right.insertBefore(b, right.firstChild);
  }

  function boot() {
    load();
    apply();
    mountButton();
    build();
    // 调试/截图用：地址栏 #set 直接开抽屉；?glass=0|1 覆盖玻璃开关
    try {
      var tq = (location.search.match(/[?&]theme=(light|dark)/) || [])[1];
      // 调试口：?frost=40&thick=50&radius=24 直接覆盖，方便截图对照
      var _q = function (k) { var m = location.search.match(new RegExp('[?&]' + k + '=([0-9.]+)')); return m ? parseFloat(m[1]) : null; };
      if (_q('frost') !== null) cur.frost = _q('frost');
      if (_q('thick') !== null) cur.thick = _q('thick');
      if (_q('radius') !== null) cur.radius = _q('radius');
      if (_q('wpblur') !== null) cur.wpBlur = _q('wpblur');
      if (_q('glass') !== null) cur.glass = _q('glass') ? 1 : 0;
      if (tq) { cur.theme = tq; apply(); }
      var g = (location.search.match(/[?&]glass=(0|1)/) || [])[1];
      if (g != null) { cur.glass = g === '1' ? 1 : 0; apply(); }
      if (location.hash === '#set') { open(true); }
    } catch (e) {}
    // 跟随系统主题变化
    try {
      window.matchMedia('(prefers-color-scheme: light)').addEventListener('change', function () {
        if (cur.theme === 'system') { apply(); }
      });
    } catch (e) {}
  }

  if (document.readyState === 'loading') { document.addEventListener('DOMContentLoaded', boot); } else { boot(); }

  window.RC2Settings = {
    get: function () { return cur; },
    set: function (patch) {
      for (var k in patch) { if (k in DEF) { cur[k] = patch[k]; } }
      apply(); save();
    },
    open: open
  };
})();
