/* 外观调节逻辑：背景通透度 / 磨砂度 / 玻璃暗度 / 壁纸亮度
   挂到 window.Look 上，glass.js 里调用 initLook() */
(function () {
  'use strict';

  var KEY = 'rc2.look';
  var DEF = { dim: 18, blur: 0, panel: 58, bright: 1.06 };

  var cur = Object.assign({}, DEF);
  try {
    var saved = JSON.parse(localStorage.getItem(KEY) || '{}');
    Object.keys(DEF).forEach(function (k) {
      if (typeof saved[k] === 'number' && isFinite(saved[k])) cur[k] = saved[k];
    });
  } catch (e) { /* 存坏了就用默认 */ }

  var root = document.documentElement;

  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }

  function apply() {
    cur.dim = clamp(cur.dim, 0, 70);
    cur.blur = clamp(cur.blur, 0, 44);
    cur.panel = clamp(cur.panel, 0, 80);
    cur.bright = clamp(cur.bright, 0.6, 1.8);

    /* 背景压暗：三档透明度，越小人越通透 */
    root.style.setProperty('--wp-dim-a', (cur.dim * 0.45).toFixed(1) + '%');
    root.style.setProperty('--wp-dim-b', (cur.dim * 0.75).toFixed(1) + '%');
    root.style.setProperty('--wp-dim-c', cur.dim.toFixed(1) + '%');
    /* 壁纸本身亮度/饱和度 */
    root.style.setProperty('--wp-bright', cur.bright.toFixed(2));
    root.style.setProperty('--wp-sat', (1 + (cur.bright - 1) * 0.5).toFixed(2));
    /* 玻璃磨砂与暗度 */
    root.style.setProperty('--lg-blur', cur.blur + 'px');
    root.style.setProperty('--wp-blur', cur.blur + 'px');
    root.style.setProperty('--panel-a', (cur.panel / 100).toFixed(2));

    try { localStorage.setItem(KEY, JSON.stringify(cur)); } catch (e) {}
  }

  function h(tag, cls, txt) {
    var el = document.createElement(tag);
    if (cls) el.className = cls;
    if (txt != null) el.textContent = txt;
    return el;
  }

  function slider(host, label, key, min, max, step, fmt) {
    var row = h('div', 'row');
    var b = h('b', '', label);
    var i = h('i', '', fmt(cur[key]));
    row.appendChild(b); row.appendChild(i);
    host.appendChild(row);

    var r = document.createElement('input');
    r.type = 'range';
    r.min = min; r.max = max; r.step = step; r.value = cur[key];
    function paint() {
      var pct = (r.value - min) / (max - min) * 100;
      r.style.setProperty('--fill', pct.toFixed(1) + '%');
    }
    paint();
    r.addEventListener('input', function () {
      cur[key] = parseFloat(r.value);
      i.textContent = fmt(cur[key]);
      paint();
      apply();
    });
    host.appendChild(r);
    return r;
  }

  function init() {
    if (document.getElementById('btnLook')) return;

    /* 真机没壁纸时也允许用（调的是玻璃），所以按钮永远在 */
    var right = document.querySelector('.tb-right');
    if (!right) return;

    var btn = h('button', 'lookbtn', '◐');
    btn.id = 'btnLook';
    btn.title = '外观：背景通透度 / 磨砂度';
    right.insertBefore(btn, right.firstChild);

    var panel = h('div', 'look');
    panel.id = 'lookPanel';
    panel.appendChild(h('h4', '', '外 观'));

    slider(panel, '背景通透度', 'dim', 0, 70, 1, function (v) { return v + '%'; });
    slider(panel, '玻璃磨砂', 'blur', 0, 44, 1, function (v) { return v + 'px'; });
    slider(panel, '玻璃暗度', 'panel', 0, 80, 1, function (v) { return v + '%'; });
    slider(panel, '壁纸亮度', 'bright', 0.6, 1.8, 0.02, function (v) { return v.toFixed(2) + '×'; });

    var foot = h('div', 'foot');
    var reset = h('button', '', '恢复默认');
    var close = h('button', 'primary', '好了');
    foot.appendChild(reset); foot.appendChild(close);
    panel.appendChild(foot);
    document.body.appendChild(panel);

    function open(on) {
      panel.classList.toggle('show', on);
      btn.classList.toggle('on', on);
    }
    btn.addEventListener('click', function (e) {
      e.stopPropagation();
      open(!panel.classList.contains('show'));
    });
    close.addEventListener('click', function () { open(false); });
    reset.addEventListener('click', function () {
      Object.assign(cur, DEF);
      /* 把滑块也拉回默认 */
      var rs = panel.querySelectorAll('input[type=range]');
      var order = ['dim', 'blur', 'panel', 'bright'];
      for (var i = 0; i < rs.length && i < order.length; i++) {
        rs[i].value = cur[order[i]];
        rs[i].dispatchEvent(new Event('input'));
      }
      apply();
    });
    document.addEventListener('pointerdown', function (e) {
      if (!panel.classList.contains('show')) return;
      if (panel.contains(e.target) || btn.contains(e.target)) return;
      open(false);
    });

    apply();
    /* 调试/截图用：地址栏加 #look 直接把面板打开 */
    if (location.hash === '#look') open(true);
  }

  window.Look = { init: init, apply: apply, cur: cur };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
