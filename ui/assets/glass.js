/* =========================================================================
   RC 搞机工具箱 · 液态玻璃引擎（glass.js）
   1) 注入两份 SVG 折射滤镜（feTurbulence + feDisplacementMap）
   2) 给玻璃表面挂鼠标高光坐标（--mx / --my）
   3) 校验 backdrop-filter 能否吃 url(#id)，不行就退化成纯模糊，绝不留白
   ========================================================================= */
(function () {
  'use strict';
  if (window.__rcGlass) return;
  window.__rcGlass = true;

  var SVG_NS = 'http://www.w3.org/2000/svg';

  function injectFilters() {
    if (document.getElementById('rcLgFilters')) return;
    var host = document.createElement('div');
    host.id = 'rcLgFilters';
    host.setAttribute('aria-hidden', 'true');
    host.style.cssText = 'position:fixed;left:0;top:0;width:0;height:0;overflow:hidden;pointer-events:none;opacity:0';

    var svg = document.createElementNS(SVG_NS, 'svg');
    svg.setAttribute('width', '0');
    svg.setAttribute('height', '0');

    function mkFilter(id, freqX, freqY, scale, octaves, seed) {
      var f = document.createElementNS(SVG_NS, 'filter');
      f.setAttribute('id', id);
      f.setAttribute('x', '-15%');
      f.setAttribute('y', '-15%');
      f.setAttribute('width', '130%');
      f.setAttribute('height', '130%');
      f.setAttribute('color-interpolation-filters', 'sRGB');

      var turb = document.createElementNS(SVG_NS, 'feTurbulence');
      turb.setAttribute('type', 'fractalNoise');
      turb.setAttribute('baseFrequency', freqX + ' ' + freqY);
      turb.setAttribute('numOctaves', String(octaves));
      turb.setAttribute('seed', String(seed));
      turb.setAttribute('stitchTiles', 'stitch');
      turb.setAttribute('result', 'noise');

      var blur = document.createElementNS(SVG_NS, 'feGaussianBlur');
      blur.setAttribute('in', 'noise');
      blur.setAttribute('stdDeviation', '1.0');
      blur.setAttribute('result', 'soft');

      var disp = document.createElementNS(SVG_NS, 'feDisplacementMap');
      disp.setAttribute('in', 'SourceGraphic');
      disp.setAttribute('in2', 'soft');
      disp.setAttribute('scale', String(scale));
      disp.setAttribute('xChannelSelector', 'R');
      disp.setAttribute('yChannelSelector', 'G');

      f.appendChild(turb);
      f.appendChild(blur);
      f.appendChild(disp);
      return f;
    }

    // 常规面：低频率 + 大位移，边缘那圈会被"掰"弯
    svg.appendChild(mkFilter('rcLgRefract', '0.022', '0.030', 22, 2, 11));
    // 弹窗：更强一点
    svg.appendChild(mkFilter('rcLgRefractWide', '0.016', '0.024', 36, 2, 27));

    host.appendChild(svg);
    document.body.appendChild(host);
  }

  /* ---------- 能力探测：backdrop-filter 支持 url(#id) 吗 ---------- */
  function supportsUrlBackdrop() {
    var el = document.createElement('div');
    var css = 'backdrop-filter: url(#rcLgRefract)';
    var webkit = '-webkit-backdrop-filter: url(#rcLgRefract)';
    el.style.cssText = 'position:absolute;width:1px;height:1px;opacity:0;pointer-events:none;';
    el.setAttribute('style', el.getAttribute('style') + ';' + css + ';' + webkit);
    document.body.appendChild(el);
    var v = getComputedStyle(el).backdropFilter || getComputedStyle(el).webkitBackdropFilter || '';
    document.body.removeChild(el);
    return /url\(/i.test(v);
  }

  /* ---------- 鼠标高光坐标 ---------- */
  var SEL = '.glass,.card,.modal,.rc-dlg,.console,.btn,.nav-item,.stat';
  var raf = 0, pending = null;

  function flush() {
    raf = 0;
    if (!pending) return;
    var el = pending.el, x = pending.x, y = pending.y;
    pending = null;
    var r = el.getBoundingClientRect();
    if (!r.width || !r.height) return;
    el.style.setProperty('--mx', ((x - r.left) / r.width * 100).toFixed(2) + '%');
    el.style.setProperty('--my', ((y - r.top) / r.height * 100).toFixed(2) + '%');
  }

  function onMove(e) {
    var t = e.target;
    if (!t || !t.closest) return;
    var el = t.closest(SEL);
    if (!el) return;
    pending = { el: el, x: e.clientX, y: e.clientY };
    if (!raf) raf = requestAnimationFrame(flush);
  }

  function boot() {
    injectFilters();
    var ok = supportsUrlBackdrop();
    document.documentElement.classList.add(ok ? 'lg-refract' : 'lg-flat');
    document.body.classList.add('lg-on');
    document.addEventListener('pointermove', onMove, { passive: true });
    // 指针离开窗口时把高光收回中线，避免残影
    document.addEventListener('pointerleave', function () {
      var hs = document.querySelectorAll(SEL);
      for (var i = 0; i < hs.length; i++) {
        hs[i].style.setProperty('--mx', '50%');
        hs[i].style.setProperty('--my', '0%');
      }
    });
  }

  if (document.body) boot();
  else document.addEventListener('DOMContentLoaded', boot);
})();
