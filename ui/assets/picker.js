/* ---------------------------------------------------------------
   内置文件选择器 —— window.pickFile({title, exts, start}) -> Promise<path|null>
   为什么要自己做：tkinter 在 HTTP 线程里 new Tk() 会让进程直接退出，
   「选取镜像没反应 / 一点就闪退」就是这个原因。
   exts: "img,bin,zip" 或 "*"（空=只看目录）
   --------------------------------------------------------------- */
(function () {
  'use strict';

  var root = null, els = {}, cur = '', sel = null, exts = '', resolver = null, seq = 0;

  function call(name, a, b) {
    if (window.call) return window.call(name, a, b);
    return fetch('/api/' + name, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ args: [a, b].filter(function (x) { return x !== undefined; }) })
    }).then(function (r) { return r.json(); });
  }

  var ICO = {
    folder: '<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" ' +
      'stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" style="opacity:.75">' +
      '<path d="M3.6 7.2a2 2 0 0 1 2-2h3.3l1.7 1.9h7.8a2 2 0 0 1 2 2v7.7a2 2 0 0 1-2 2H5.6a2 2 0 0 1-2-2z"/></svg>',
    file: '<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" ' +
      'stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" style="opacity:.7">' +
      '<path d="M13.5 3.8H7.4a2 2 0 0 0-2 2v12.4a2 2 0 0 0 2 2h9.2a2 2 0 0 0 2-2V9z"/>' +
      '<path d="M13.4 3.9v5.2h5.1"/></svg>'
  };

  function h(tag, cls, txt) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (txt != null) e.textContent = txt;
    return e;
  }

  function human(n) {
    if (n == null) return '';
    if (n < 1024) return n + ' B';
    if (n < 1048576) return (n / 1024).toFixed(1) + ' KB';
    if (n < 1073741824) return (n / 1048576).toFixed(1) + ' MB';
    return (n / 1073741824).toFixed(2) + ' GB';
  }

  function build() {
    if (root) return;
    root = h('div', 'pk-root');
    root.innerHTML = ''
      + '<div class="pk-mask"></div>'
      + '<div class="pk" role="dialog" aria-modal="true">'
      + '  <div class="pk-head"><div class="pk-title"></div>'
      + '    <button class="pk-close" title="关闭">&#10005;</button></div>'
      + '  <div class="pk-bar">'
      + '    <button class="pk-up" title="上一层">上一层</button>'
      + '    <button class="pk-roots" title="回到用户目录">主目录</button>'
      + '    <div class="pk-crumb"></div>'
      + '  </div>'
      + '  <div class="pk-list"></div>'
      + '  <div class="pk-foot">'
      + '    <input class="pk-input" spellcheck="false" placeholder="完整路径（也可以直接粘贴）">'
      + '    <button class="pk-btn pk-cancel">取消</button>'
      + '    <button class="pk-btn primary pk-ok" disabled>选择</button>'
      + '  </div>'
      + '</div>';
    document.body.appendChild(root);

    els.title = root.querySelector('.pk-title');
    els.crumb = root.querySelector('.pk-crumb');
    els.list = root.querySelector('.pk-list');
    els.input = root.querySelector('.pk-input');
    els.ok = root.querySelector('.pk-ok');

    root.querySelector('.pk-mask').addEventListener('click', function () { done(null); });
    root.querySelector('.pk-close').addEventListener('click', function () { done(null); });
    root.querySelector('.pk-cancel').addEventListener('click', function () { done(null); });
    root.querySelector('.pk-up').addEventListener('click', function () { go(els.parent); });
    root.querySelector('.pk-roots').addEventListener('click', function () { go(els.home); });
    root.querySelector('.pk-list').addEventListener('dblclick', onDbl);
    els.input.addEventListener('keydown', function (e) {
      if (e.key === 'Enter') {
        e.preventDefault();
        var v = els.input.value.trim();
        if (!v) return;
        call('fs_list', v, exts).then(function (r) {
          if (r && r.ok) { go(r.path); } else { pick(v); }
        });
      }
    });
    els.input.addEventListener('input', function () {
      sel = els.input.value.trim() || null;
      els.ok.disabled = !sel;
    });
    els.ok.addEventListener('click', function () { done(sel); });
  }

  function go(path) {
    if (!path) return;
    var my = ++seq;
    call('fs_list', path, exts).then(function (r) {
      if (my !== seq) return;
      if (!r || !r.ok) { els.list.innerHTML = '<div class="pk-empty">打不开：' + ((r && r.msg) || path) + '</div>'; return; }
      cur = r.path; els.parent = r.parent; els.home = els.home || r.path;
      render(r);
    });
  }

  function render(r) {
    els.title.textContent = els.titleText || '选择文件';

    // 面包屑：把 C:\a\b 拆成可点片段
    els.crumb.innerHTML = '';
    var parts = r.path.replace(/\\+$/, '').split('\\');
    var acc = '';
    parts.forEach(function (p, i) {
      acc = i === 0 ? p : acc + '\\' + p;
      var seg = acc;
      if (i) els.crumb.appendChild(document.createTextNode(' › '));
      var b = h('b', '', p || seg);
      b.addEventListener('click', function () { go(seg + (i === 0 ? '\\' : '')); });
      els.crumb.appendChild(b);
    });

    els.list.innerHTML = '';
    if (!r.dirs.length && !r.files.length) {
      els.list.appendChild(h('div', 'pk-empty', '这个目录里没有可选的文件'));
    }
    r.dirs.forEach(function (d) {
      var row = h('div', 'pk-row');
      row.innerHTML = '<span class="pk-ico">' + ICO.folder + '</span>';
      row.appendChild(h('span', 'pk-name', d.name));
      row.addEventListener('click', function () { go(d.path); });
      els.list.appendChild(row);
    });
    r.files.forEach(function (f) {
      var row = h('div', 'pk-row');
      row.innerHTML = '<span class="pk-ico">' + ICO.file + '</span>';
      row.appendChild(h('span', 'pk-name', f.name));
      row.appendChild(h('span', 'pk-meta', human(f.size)));
      row.addEventListener('click', function () {
        Array.prototype.forEach.call(els.list.querySelectorAll('.pk-row.sel'), function (x) { x.classList.remove('sel'); });
        row.classList.add('sel');
        pick(f.path);
      });
      row.addEventListener('dblclick', function () { pick(f.path); done(f.path); });
      els.list.appendChild(row);
    });
  }

  function onDbl(e) {
    var row = e.target.closest ? e.target.closest('.pk-row') : null;
    if (!row) return;
  }

  function pick(path) {
    sel = path;
    els.input.value = path;
    els.ok.disabled = false;
  }

  function done(v) {
    root.classList.remove('show');
    if (resolver) { var r = resolver; resolver = null; r(v); }
  }

  /* 调试口：地址栏加 #pk 自动打开选择器（截图/自测用） */
  document.addEventListener('DOMContentLoaded', function () {
    if (location.hash === '#pk') {
      setTimeout(function () { window.pickFile({ title: '选择镜像文件', exts: 'img' }); }, 700);
    }
  });

  window.pickFile = function (opt) {
    opt = opt || {};
    build();
    exts = opt.exts || '';
    els.titleText = opt.title || '选择文件';
    sel = null; els.ok.disabled = true; els.input.value = ''; els.home = null;
    root.classList.add('show');
    var start = opt.start || null;
    if (start) { go(start); }
    else {
      call('fs_roots').then(function (r) {
        var home = (r && r.home) || 'C:\\';
        els.home = home;
        go(home);
      });
    }
    setTimeout(function () { try { els.input.focus(); } catch (e) {} }, 60);
    return new Promise(function (res) { resolver = res; });
  };
})();
