/* ==========================================================================
   RC 搞机工具箱 · glass2.js
   管三件事：主题切换、液态玻璃（折射滤镜 + 指针高光）、数值滚动。
   不碰业务逻辑，失败了也不影响主程序。
   ========================================================================== */
(function () {
  'use strict';

  var LS_THEME = 'rc2.theme';

  /* ------------------------- 1. 主题 ------------------------- */

  function systemTheme() {
    try {
      return window.matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark';
    } catch (e) { return 'dark'; }
  }

  function applyTheme(t, remember) {
    document.documentElement.setAttribute('data-theme', t);
    if (remember) { try { localStorage.setItem(LS_THEME, t); } catch (e) {} }
    var b = document.getElementById('btnTheme');
    if (b) {
      b.title = t === 'light' ? '切到深色' : '切到浅色';
      b.setAttribute('aria-label', b.title);
    }
  }

  function initTheme() {
    var saved = null;
    try { saved = localStorage.getItem(LS_THEME); } catch (e) {}
    // 调试用：?theme=light / ?theme=dark 直接定一版，便于截图核对
    var q = null;
    try { q = (location.search.match(/[?&]theme=(light|dark)/) || [])[1]; } catch (e) {}
    if (q) { applyTheme(q, false); return; }
    applyTheme(saved === 'light' || saved === 'dark' ? saved : systemTheme(), false);

    // 没手动选过就跟着系统走
    try {
      window.matchMedia('(prefers-color-scheme: light)').addEventListener('change', function () {
        var s = null;
        try { s = localStorage.getItem(LS_THEME); } catch (e) {}
        if (!s) { applyTheme(systemTheme(), false); }
      });
    } catch (e) {}
  }

  function makeThemeButton() {
    var right = document.querySelector('.tb-right');
    if (!right || document.getElementById('btnTheme')) { return; }
    var b = document.createElement('button');
    b.className = 'themebtn';
    b.id = 'btnTheme';
    b.innerHTML =
      '<svg class="ico-sun" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" ' +
      'stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
      '<circle cx="12" cy="12" r="4.2"></circle>' +
      '<path d="M12 2.6v2.2M12 19.2v2.2M2.6 12h2.2M19.2 12h2.2' +
      'M5.4 5.4l1.6 1.6M17 17l1.6 1.6M18.6 5.4L17 7M7 17l-1.6 1.6"></path></svg>' +
      '<svg class="ico-moon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" ' +
      'stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
      '<path d="M20.5 14.2A8.6 8.6 0 1 1 9.8 3.5a7 7 0 0 0 10.7 10.7z"></path></svg>';
    b.addEventListener('click', function () {
      var cur = document.documentElement.getAttribute('data-theme') === 'light' ? 'light' : 'dark';
      applyTheme(cur === 'light' ? 'dark' : 'light', true);
    });
    right.insertBefore(b, right.firstChild);
  }

  /* ------------------------- 2. 液态玻璃 ------------------------- */

  var FILTERS =
    '<svg id="rc2GlassFilters" width="0" height="0" style="position:absolute;pointer-events:none" aria-hidden="true">' +
    '<filter id="rcGlassRefract" x="-20%" y="-20%" width="140%" height="140%" color-interpolation-filters="sRGB">' +
    // 高频 + 小位移：只让边框那一圈"弯"，中间保持平整
    '<feTurbulence type="fractalNoise" baseFrequency="0.028 0.038" numOctaves="2" seed="7" stitchTiles="stitch" result="n"/>' +
    '<feGaussianBlur in="n" stdDeviation="0.9" result="s"/>' +
    '<feDisplacementMap in="SourceGraphic" in2="s" scale="16" xChannelSelector="R" yChannelSelector="G"/>' +
    '</filter>'
    + '<filter id="rcGlassRefractBig" x="-25%" y="-25%" width="150%" height="150%" color-interpolation-filters="sRGB">'
    + '<feTurbulence type="fractalNoise" baseFrequency="0.012 0.02" numOctaves="2" seed="3" stitchTiles="stitch" result="n"/>'
    + '<feGaussianBlur in="n" stdDeviation="1.2" result="s"/>'
    + '<feDisplacementMap in="SourceGraphic" in2="s" scale="42" xChannelSelector="R" yChannelSelector="G"/>'
    + '</filter></svg>';

  function mountFilters() {
    if (document.getElementById('rc2GlassFilters')) { return; }
    var d = document.createElement('div');
    d.style.cssText = 'position:fixed;left:-9999px;top:0;width:0;height:0;overflow:hidden';
    d.innerHTML = FILTERS;
    document.body.appendChild(d);
  }

  function supportsUrlBackdrop() {
    try {
      var t = document.createElement('div');
      t.style.cssText = 'position:fixed;left:-9999px;backdrop-filter:url(#rcGlassRefract)';
      document.body.appendChild(t);
      var v = (getComputedStyle(t).backdropFilter || getComputedStyle(t).webkitBackdropFilter || '');
      document.body.removeChild(t);
      return /url\(/i.test(v);
    } catch (e) { return false; }
  }

  function initGlass() {
    mountFilters();
    var ok = supportsUrlBackdrop();
    document.documentElement.classList.add(ok ? 'lg-refract' : 'lg-flat');
  }

  // 指针高光：卡片 / 面板 / 弹窗
  var hot = null, raf = 0;
  function markHot(e) {
    var el = e.target && e.target.closest
      ? e.target.closest('.card,.glass,.console,.rc-dlg,.btn,.nav-item,.stat') : null;
    if (el === hot) { return; }
    if (hot) { hot.style.setProperty('--mx', '50%'); hot.style.setProperty('--my', '0%'); }
    hot = el;
  }
  function initHighlight() {
    document.addEventListener('pointermove', function (e) {
      markHot(e);
      if (!hot || raf) { return; }
      raf = requestAnimationFrame(function () {
        raf = 0;
        if (!hot) { return; }
        var r = hot.getBoundingClientRect();
        if (r.width && r.height) {
          hot.style.setProperty('--mx', ((e.clientX - r.left) / r.width * 100).toFixed(1) + '%');
          hot.style.setProperty('--my', ((e.clientY - r.top) / r.height * 100).toFixed(1) + '%');
        }
      });
    }, { passive: true });
    document.addEventListener('pointerleave', function () {
      if (hot) { hot.style.setProperty('--mx', '50%'); hot.style.setProperty('--my', '0%'); hot = null; }
    }, { passive: true });
  }

  /* ------------------------- 3. 数值滚动 ------------------------- */

  function numOf(s) {
    var m = String(s).match(/^-?\d+(\.\d+)?/);
    return m ? parseFloat(m[0]) : null;
  }

  function roll(el, from, to, suffix, ms) {
    var t0 = performance.now();
    function frame(t) {
      var p = Math.min(1, (t - t0) / ms);
      var e = 1 - Math.pow(1 - p, 3);
      var v = from + (to - from) * e;
      var dec = (String(to).split('.')[1] || '').length;
      el.textContent = v.toFixed(dec) + suffix;
      if (p < 1) { requestAnimationFrame(frame); } else { el.textContent = to + suffix; }
    }
    requestAnimationFrame(frame);
  }

  function initRoll() {
    // 只观察 .stat-value，值真的变了才滚（并且只滚一次）
    var obs = new MutationObserver(function (muts) {
      muts.forEach(function (m) {
        var el = m.target.nodeType === 1 ? m.target : m.target.parentElement;
        if (!el || !el.classList || !el.classList.contains('stat-value')) { return; }
        var txt = (el.textContent || '').trim();
        if (!/[0-9]/.test(txt)) { return; }
        var to = numOf(txt);
        if (to === null) { return; }
        var suffix = txt.replace(/^-?\d+(\.\d+)?/, '');
        var prev = parseFloat(el.getAttribute('data-v'));
        el.setAttribute('data-v', String(to));
        if (isNaN(prev) || prev === to) { return; }
        el.classList.remove('tick'); void el.offsetWidth; el.classList.add('tick');
        roll(el, prev, to, suffix, 420);
      });
    });
    obs.observe(document.body, { subtree: true, childList: true, characterData: true });
  }

  /* ------------------------- 启动 ------------------------- */

  function boot() {
    initTheme();
    makeThemeButton();
    initGlass();
    initHighlight();
    initRoll();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else { boot(); }

  window.RC2Theme = {
    set: function (t) { applyTheme(t, true); },
    get: function () { return document.documentElement.getAttribute('data-theme'); }
  };
})();
