/* =========================================================================
   RC 搞机工具箱 · 对话框（dialog.js）
   替代 window.confirm / window.prompt —— 那两个在 Edge --app 窗口里是
   浏览器原生小窗，样式不可控，输入框还经常拿不到焦点（所以会"改不了"）。
   这里给出一套液态玻璃弹窗，并且把「0 是合法值」这类坑处理掉。

   用法：
     await askConfirm('要重启设备吗？')                 -> true / false
     await askConfirm('...', { danger:true, title:'解锁 BL' })
     await askValue({ title:'修改亮度', label:'屏幕亮度', value:128,
                      min:0, max:255, unit:'级', hint:'...' })   -> '128' / null
   ========================================================================= */
(function () {
  'use strict';
  if (window.askConfirm && window.askConfirm.__rc) return;

  var root = null, panel = null, els = {}, current = null, lastFocus = null;
  var queue = Promise.resolve();

  function h(tag, cls, txt) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (txt != null) e.textContent = txt;
    return e;
  }

  function build() {
    if (root) return root;
    root = h('div', 'rc-dlg-root');
    root.hidden = true;

    var mask = h('div', 'rc-dlg-mask');
    panel = h('div', 'rc-dlg');

    els.kicker = h('div', 'rc-dlg-kicker');
    els.title = h('div', 'rc-dlg-title');
    var head = h('div', 'rc-dlg-head');
    head.appendChild(els.kicker);
    head.appendChild(els.title);

    els.body = h('div', 'rc-dlg-body');

    els.field = h('div', 'rc-dlg-field');
    els.fieldLabel = h('div', 'rc-dlg-fieldlabel');
    els.fieldRange = h('span', 'rc-dlg-range');
    els.fieldLabel.appendChild(h('span', '', ''));
    els.fieldLabel.firstChild.className = 'rc-dlg-flabel';
    els.fieldLabel.appendChild(els.fieldRange);

    var wrap = h('div', 'rc-dlg-inwrap');
    els.minus = h('button', 'rc-dlg-step', '−');
    els.minus.type = 'button';
    els.plus = h('button', 'rc-dlg-step', '+');
    els.plus.type = 'button';
    els.input = h('input', 'rc-dlg-input');
    els.input.type = 'text';
    els.input.setAttribute('spellcheck', 'false');
    els.input.setAttribute('autocomplete', 'off');
    els.unit = h('div', 'rc-dlg-unit');
    wrap.appendChild(els.minus);
    wrap.appendChild(els.input);
    wrap.appendChild(els.unit);
    wrap.appendChild(els.plus);

    els.err = h('div', 'rc-dlg-err');
    els.hint = h('div', 'rc-dlg-hint');

    els.field.appendChild(els.fieldLabel);
    els.field.appendChild(wrap);
    els.field.appendChild(els.err);
    els.body.appendChild(els.field);

    els.foot = h('div', 'rc-dlg-foot');
    els.cancel = h('button', 'btn ghost', '取消');
    els.cancel.type = 'button';
    els.ok = h('button', 'btn', '确定');
    els.ok.type = 'button';
    els.foot.appendChild(els.cancel);
    els.foot.appendChild(els.ok);

    panel.appendChild(head);
    panel.appendChild(els.body);
    panel.appendChild(els.foot);
    root.appendChild(mask);
    root.appendChild(panel);
    document.body.appendChild(root);

    mask.addEventListener('click', function () { close(false); });
    els.cancel.addEventListener('click', function () { close(false); });
    els.ok.addEventListener('click', function () { close(true); });
    els.minus.addEventListener('click', function () { bump(-1); });
    els.plus.addEventListener('click', function () { bump(1); });
    els.input.addEventListener('keydown', function (e) {
      if (e.key === 'Enter') { e.preventDefault(); close(true); }
      if (e.key === 'Escape') { e.preventDefault(); close(false); }
      if (e.key === 'ArrowUp') { e.preventDefault(); bump(1); }
      if (e.key === 'ArrowDown') { e.preventDefault(); bump(-1); }
    });
    root.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(false); }
    });
    return root;
  }

  /* 数字步进：0 也算合法，别用 `|| 默认值` 这种写法 */
  function bump(dir) {
    if (!current || !current.numeric) return;
    var st = current.step;
    if (!st) st = 1;
    var cur = parseFloat(els.input.value);
    if (!isFinite(cur)) cur = (current.value != null && isFinite(parseFloat(current.value))) ? parseFloat(current.value) : 0;
    var next = cur + dir * st;
    if (current.min != null) next = Math.max(current.min, next);
    if (current.max != null) next = Math.min(current.max, next);
    if (current.integer) next = Math.round(next);
    els.input.value = String(round(next, current.step < 1 ? 2 : 0));
    els.err.textContent = '';
    els.input.focus();
    els.input.select();
  }

  function round(v, d) {
    var m = Math.pow(10, d);
    return Math.round(v * m) / m;
  }

  function close(ok) {
    if (!current) return;
    var cur = current;
    var val = els.input.value;
    if (ok && cur.mode === 'value') {
      var msg = validate(cur, val);
      if (msg) { els.err.textContent = msg; els.input.focus(); els.input.select(); return; }
    }
    root.hidden = true;
    panel.classList.remove('danger');
    current = null;
    try { if (lastFocus && lastFocus.focus) lastFocus.focus(); } catch (e) {}
    if (cur.mode === 'value') cur.resolve(ok ? els.input.value.trim() : null);
    else cur.resolve(!!ok);
    queue = queue.then(function () { return Promise.resolve(); });
    setTimeout(drain, 0);
  }

  function validate(cur, raw) {
    var v = String(raw == null ? '' : raw).trim();
    if (v === '') return '不能为空';
    if (!cur.numeric) return '';
    if (!/^[+]?[-]?\d*\.?\d+$/.test(v)) return '请输入数字';
    var n = parseFloat(v);
    if (!isFinite(n)) return '不是合法数字';
    if (cur.integer && Math.round(n) !== n) return '这个参数只接受整数';
    if (cur.min != null && n < cur.min) return '不能小于 ' + cur.min;
    if (cur.max != null && n > cur.max) return '不能大于 ' + cur.max;
    return '';
  }

  var draining = false;
  function drain() {
    if (draining) return;
    draining = true;
    queue = queue.then(function () { draining = false; });
    draining = false;
  }

  function open(cfg) {
    return new Promise(function (resolve) {
      var run = function () {
        build();
        current = cfg;
        cfg.resolve = resolve;
        lastFocus = document.activeElement;

        panel.classList.toggle('danger', !!cfg.danger);
        els.kicker.textContent = cfg.kicker || (cfg.mode === 'value' ? '修改参数' : '请确认');
        els.title.textContent = cfg.title || '';
        els.title.hidden = !cfg.title;

        /* 正文：逐行渲染，textContent 杜绝 HTML 注入 */
        els.body.innerHTML = '';
        var lines = String(cfg.message || '').split('\n');
        for (var i = 0; i < lines.length; i++) {
          var ln = lines[i];
          if (!ln.trim()) { els.body.appendChild(h('div', 'rc-dlg-line', '')); continue; }
          var cls = 'rc-dlg-line';
          if (/⚠|警告|危险|变砖|清空|失败/.test(ln)) cls += ' warn';
          els.body.appendChild(h('div', cls, ln));
        }

        /* 正文清空时把输入区和提示重新挂回来（build 时它们挂在 body 里） */
        els.body.appendChild(els.field);
        els.body.appendChild(els.hint);

        var isValue = cfg.mode === 'value';
        els.field.hidden = !isValue;
        els.hint.hidden = !cfg.hint;
        if (cfg.hint) els.hint.textContent = cfg.hint;

        if (isValue) {
          els.fieldLabel.firstChild.textContent = cfg.label || '数值';
          var rng = '';
          if (cfg.min != null && cfg.max != null) rng = cfg.min + ' ~ ' + cfg.max;
          else if (cfg.min != null) rng = '≥ ' + cfg.min;
          else if (cfg.max != null) rng = '≤ ' + cfg.max;
          if (rng && cfg.unit) rng += ' ' + cfg.unit;
          els.fieldRange.textContent = rng;
          els.unit.textContent = cfg.unit || '';
          els.unit.hidden = !cfg.unit;
          els.input.value = (cfg.value === null || cfg.value === undefined) ? '' : String(cfg.value);
          els.input.setAttribute('inputmode', cfg.numeric === false ? 'text' : 'decimal');
          els.err.textContent = '';
          els.minus.hidden = !cfg.numeric;
          els.plus.hidden = !cfg.numeric;
        }

        els.ok.textContent = cfg.okText || '确定';
        els.cancel.textContent = cfg.cancelText || '取消';
        els.ok.className = cfg.danger ? 'btn red' : 'btn primary';

        root.hidden = false;
        setTimeout(function () {
          if (isValue) { els.input.focus(); els.input.select(); }
          else { els.ok.focus(); }
        }, 30);
      };

      // 串行：同一时间只开一个，避免叠窗
      queue = queue.then(run).catch(function () { resolve(false); });
    });
  }

  /* ---------------- 对外 API ---------------- */

  function askConfirm(message, opts) {
    opts = opts || {};
    return open({
      mode: 'confirm',
      message: message,
      title: opts.title || '',
      kicker: opts.kicker || '',
      danger: !!opts.danger,
      okText: opts.okText || '确定',
      cancelText: opts.cancelText || '取消'
    }).then(function (v) { return v === true; });
  }

  function askValue(opts) {
    opts = opts || {};
    return open({
      mode: 'value',
      message: opts.message || '',
      title: opts.title || '修改数值',
      kicker: opts.kicker || '',
      label: opts.label || '数值',
      value: opts.value,
      min: (opts.min === undefined || opts.min === null || opts.min === '') ? null : Number(opts.min),
      max: (opts.max === undefined || opts.max === null || opts.max === '') ? null : Number(opts.max),
      step: (opts.step === undefined || opts.step === null || opts.step === '') ? null : Number(opts.step),
      unit: opts.unit || '',
      hint: opts.hint || '',
      integer: opts.integer !== false,
      numeric: opts.numeric !== false,
      danger: !!opts.danger,
      okText: opts.okText || '写入'
    });
  }

  function askText(opts) {
    opts = opts || {};
    return open({
      mode: 'value',
      message: opts.message || '',
      title: opts.title || '输入',
      kicker: opts.kicker || '',
      label: opts.label || '',
      value: opts.value,
      unit: '',
      hint: opts.hint || '',
      numeric: false
    });
  }

  askConfirm.__rc = true;
  window.askConfirm = askConfirm;
  window.askValue = askValue;
  window.askText = askText;
})();
