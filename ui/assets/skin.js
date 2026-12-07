/* RC 搞机工具箱 · skin.js
   只做三件事：日志行入场、切页时重播一次编排好的入场、导航键盘可达。
   一律不碰业务逻辑，不新增依赖。 */
(function () {
  'use strict';

  var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* 1) 日志行：新行淡入（一次性，不叠加滚动动画） */
  function tagLogLines(root) {
    var lines = root.querySelectorAll('div,span,p');
    for (var i = 0; i < lines.length; i++) {
      var el = lines[i];
      if (el.classList.contains('ln') || el.children.length) continue;
      if (!el.textContent || !el.textContent.trim()) continue;
      el.classList.add('ln');
    }
  }

  function watchConsole() {
    var body = document.getElementById('logBody');
    if (!body) return;
    tagLogLines(body);
    var mo = new MutationObserver(function (muts) {
      for (var i = 0; i < muts.length; i++) {
        var added = muts[i].addedNodes;
        for (var j = 0; j < added.length; j++) {
          var n = added[j];
          if (n.nodeType === 1) {
            if (!n.children.length) n.classList.add('ln');
            else tagLogLines(n);
          }
        }
      }
    });
    mo.observe(body, { childList: true, subtree: true });
  }

  /* 2) 切页：重播一次入场（唯一一处编排过的动效） */
  function watchPage() {
    var wrap = document.getElementById('pageWrap');
    if (!wrap) return;
    var last = null;
    var mo = new MutationObserver(function () {
      if (reduce) return;
      var first = wrap.firstElementChild;
      if (!first || first === last) return;
      last = first;
      var kids = wrap.children;
      for (var i = 0; i < kids.length; i++) {
        var el = kids[i];
        el.style.animation = 'none';
        /* 读一次布局，强制重排后再挂回动画 */
        void el.offsetWidth;
        el.style.animation = '';
      }
    });
    mo.observe(wrap, { childList: true });
  }

  /* 3) 导航键盘可达：上下键在导航项之间移动并回车进入 */
  function navKeys() {
    document.addEventListener('keydown', function (e) {
      if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
      var t = e.target;
      if (!t || !t.closest || !t.closest('.sidebar')) return;
      var items = Array.prototype.slice.call(document.querySelectorAll('.sidebar .nav-item, .sidebar .item, .sidebar [data-page]'));
      if (!items.length) return;
      var idx = items.indexOf(t.closest('.nav-item, .item, [data-page]'));
      if (idx < 0) return;
      e.preventDefault();
      var next = items[(idx + (e.key === 'ArrowDown' ? 1 : items.length - 1)) % items.length];
      next.focus();
    });
  }

  function init() {
    watchConsole();
    watchPage();
    navKeys();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
