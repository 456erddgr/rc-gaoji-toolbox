/* RC 搞机工具箱 - 前端逻辑 */
'use strict';

const API_BASE = '/api/';

/* ---------- 日志 ---------- */
const logBody = () => document.getElementById('logBody');
function log(msg, level = 'info') {
  const box = logBody();
  if (!box) return;
  const t = new Date().toTimeString().slice(0, 8);
  const div = document.createElement('div');
  div.className = 'log-line log-' + level;
  div.innerHTML = '<span class="log-ts">' + t + '</span>' + esc(msg);
  box.appendChild(div);
  box.scrollTop = box.scrollHeight;
  while (box.childNodes.length > 500) box.removeChild(box.firstChild);
}
function esc(s) {
  return String(s).replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));
}

/* ---------- Toast ---------- */
function toast(msg, kind = '') {
  let wrap = document.getElementById('toastWrap');
  if (!wrap) {
    wrap = document.createElement('div');
    wrap.id = 'toastWrap';
    document.body.appendChild(wrap);
  }
  const t = document.createElement('div');
  t.className = 'toast ' + kind;
  t.textContent = msg;
  wrap.appendChild(t);
  setTimeout(() => {
    t.classList.add('out');
    setTimeout(() => t.remove(), 320);
  }, 2600);
}

/* ---------- 工具 ---------- */
function kv(k, v, sub) {
  const s = sub
    ? '<span class="kv-sub">' + (v == null ? '' : v) + '</span>'
    : '';
  return '<div class="kv-row">' +
    '<span class="kv-k">' + k + '</span>' +
    '<span class="kv-v">' + (v == null ? '' : v) + s + '</span>' +
    '</div>';
}
function kbHuman(kb) {
  kb = Number(kb) || 0;
  if (kb < 1024) return kb + ' KB';
  if (kb < 1048576) return (kb / 1024).toFixed(1) + ' MB';
  return (kb / 1048576).toFixed(2) + ' GB';
}
function tmpColor(t) {
  if (t == null) return 'green';
  if (t < 50) return 'green';
  if (t < 65) return 'orange';
  return 'red';
}
function pctColor(p) {
  if (p > 30) return 'green';
  if (p > 15) return 'orange';
  return 'red';
}
async function call(method, ...args) {
  // ★ 双通道：优先 pywebview 原生通道（file:// 下 fetch 会永久挂起导致卡死）
  try {
    const wv = window.pywebview && window.pywebview.api;
    if (wv && typeof wv[method] === 'function') {
      const raw = await wv[method](...args);
      return typeof raw === 'string' ? JSON.parse(raw) : raw;
    }
  } catch (e) {
    log('原生通道失败 ' + method + ': ' + e, 'err');
  }
  // 兜底：HTTP（仅 Edge --app 模式可用）
  try {
    const resp = await fetch(API_BASE + method, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ args: args }),
      signal: AbortSignal.timeout(20000)
    });
    const raw = await resp.text();
    return JSON.parse(raw);
  } catch (e) {
    log('调用失败 ' + method + ': ' + e, 'err');
    return null;
  }
}

/* ---------- 页面注册表 ---------- */
var NAV_ICONS = {"◈": "<svg viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.6\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><rect x=\"3.5\" y=\"3.5\" width=\"7\" height=\"7\" rx=\"1.6\"/><rect x=\"13.5\" y=\"3.5\" width=\"7\" height=\"7\" rx=\"1.6\"/><rect x=\"3.5\" y=\"13.5\" width=\"7\" height=\"7\" rx=\"1.6\"/><rect x=\"13.5\" y=\"13.5\" width=\"7\" height=\"7\" rx=\"1.6\"/></svg>", "⚡": "<svg viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.6\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><path d=\"M3 12.5h3.6l2-5 3 10 2.2-6h3.2\"/></svg>", "▤": "<svg viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.6\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><rect x=\"3.5\" y=\"4.5\" width=\"17\" height=\"6\" rx=\"1.6\"/><rect x=\"3.5\" y=\"13.5\" width=\"17\" height=\"6\" rx=\"1.6\"/></svg>", "❄": "<svg viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.6\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><circle cx=\"12\" cy=\"12\" r=\"2.4\"/><path d=\"M12 3.5v3M12 17.5v3M3.5 12h3M17.5 12h3M6.2 6.2l2.1 2.1M15.7 15.7l2.1 2.1M17.8 6.2l-2.1 2.1M8.3 15.7l-2.1 2.1\"/></svg>", "⚿": "<svg viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.6\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><path d=\"M12 3.6 19 6v5.6c0 3.9-2.9 7.1-7 8.8-4.1-1.7-7-4.9-7-8.8V6z\"/><path d=\"M12 11.2v3.4\"/></svg>", "▦": "<svg viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.6\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><rect x=\"3.5\" y=\"3.5\" width=\"7\" height=\"7\" rx=\"1.4\"/><rect x=\"13.5\" y=\"3.5\" width=\"7\" height=\"7\" rx=\"1.4\"/><rect x=\"3.5\" y=\"13.5\" width=\"7\" height=\"7\" rx=\"1.4\"/><rect x=\"13.5\" y=\"13.5\" width=\"7\" height=\"7\" rx=\"1.4\"/><path d=\"M6 6.5h2M16 6.5h2M6 16.5h2M16 16.5h2\"/></svg>", "⛁": "<svg viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.6\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><ellipse cx=\"12\" cy=\"6.2\" rx=\"7\" ry=\"2.7\"/><path d=\"M5 6.2v11.6c0 1.5 3.1 2.7 7 2.7s7-1.2 7-2.7V6.2\"/><path d=\"M5 12c0 1.5 3.1 2.7 7 2.7s7-1.2 7-2.7\"/></svg>", "⚙": "<svg viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.6\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><path d=\"M12 4v6.5\"/><path d=\"M8 10.5h8\"/><rect x=\"5\" y=\"13.5\" width=\"14\" height=\"6\" rx=\"1.6\"/><path d=\"M8.5 4h7\"/></svg>", "⚒": "<svg viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.6\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><path d=\"M4 7h9M17 7h3M4 12h3M11 12h9M4 17h9M17 17h3\"/></svg>", "🛰": "<svg viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.6\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><circle cx=\"12\" cy=\"12\" r=\"8.2\"/><circle cx=\"12\" cy=\"12\" r=\"2.2\"/><path d=\"M12 3.8v3.6M12 16.6v3.6M3.8 12h3.6M16.6 12h3.6\"/></svg>", "⬇": "<svg viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.6\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><path d=\"M12 4v10.5\"/><path d=\"M7.8 10.6 12 14.8l4.2-4.2\"/><path d=\"M5 18.5h14\"/></svg>", "▣": "<svg viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.6\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><rect x=\"3.5\" y=\"5\" width=\"17\" height=\"11\" rx=\"1.8\"/><path d=\"M9 19.5h6\"/><path d=\"M12 16v3.5\"/></svg>", "⊛": "<svg viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.6\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><path d=\"M8.4 8.2h7.2c1.6 0 2.9 1.3 2.9 2.9v3.6c0 1.6-1.3 2.9-2.9 2.9H8.4c-1.6 0-2.9-1.3-2.9-2.9v-3.6c0-1.6 1.3-2.9 2.9-2.9z\"/><path d=\"M9.4 8.2V6.6M14.6 8.2V6.6\"/><path d=\"M9 12.4v1.4M15 12.4v1.4\"/></svg>", "⌨": "<svg viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.6\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><rect x=\"3\" y=\"6\" width=\"18\" height=\"12\" rx=\"2\"/><path d=\"M7 10h.01M10.5 10h.01M14 10h.01M17.5 10h.01M7 13.4h10\"/></svg>", "✳": "<svg viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.6\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><path d=\"M12 4.5v15\"/><path d=\"M4.9 8.2l14.2 7.6\"/><path d=\"M19.1 8.2 4.9 15.8\"/></svg>", "◎": "<svg viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.6\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><path d=\"M2.6 12S6 5.8 12 5.8 21.4 12 21.4 12 18 18.2 12 18.2 2.6 12 2.6 12z\"/><circle cx=\"12\" cy=\"12\" r=\"2.8\"/></svg>", "ⓘ": "<svg viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.6\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><circle cx=\"12\" cy=\"12\" r=\"8.2\"/><path d=\"M12 11v5.2M12 7.9h.01\"/></svg>"};
function navIco(k){ return NAV_ICONS[k] || k; }
function navIco(k){ return NAV_ICONS[k] || k; }
const PAGES = [
  { id: 'overview', name: '总览', ico: '◈', render: renderOverview },
  { id: 'perf', name: '性能', ico: '⚡', render: renderPerf },
  { id: 'memory', name: '内存/虚拟内存', ico: '▤', render: renderMemory },
  { id: 'fan', name: '风扇/温度', ico: '❄', render: renderFan },
  { id: 'root', name: 'Root/模块', ico: '⚿', render: renderRoot },
  { id: 'apps', name: '应用管理', ico: '▦', render: renderApps },
  { id: 'backup', name: '分区备份', ico: '⛁', render: renderBackup },
  { id: 'flash', name: '刷机/恢复', ico: '⚙', render: renderFlash },
  { id: 'restore', name: '原厂恢复', ico: '↺', render: renderRestore },
  { id: 'tune', name: '调参/固件', ico: '⚒', render: renderTune },
  { id: 'dji', name: '无人机调参', ico: '🛰', render: renderDji },
  { id: 'fw', name: '固件仓库', ico: '⬇', render: renderFw },
  { id: 'screen', name: '投屏/截图', ico: '▣', render: renderMirrorV2 },
  { id: 'goggles', name: '眼镜投屏', ico: '◎', render: renderGoggles },
  { id: 'pad', name: '虚拟手柄', ico: '⊛', render: renderPad },
  { id: 'term', name: '命令终端', ico: '⌨', render: renderTerm },
  { id: 'tools', name: '实用工具', ico: '✳', render: renderTools },
  { id: 'about', name: '关于/免责', ico: 'ⓘ', render: renderAbout },
];

let curPage = 'overview';

/* ---------- 侧栏 ---------- */
function buildSidebar() {
  const sb = document.getElementById('sidebar');
  sb.innerHTML = '';
  PAGES.forEach(p => {
    const d = document.createElement('div');
    d.className = 'nav-item' + (p.id === curPage ? ' active' : '');
    d.innerHTML = '<span class="nav-ico">' + navIco(p.ico) + '</span><span>' + p.name + '</span>';
    d.onclick = () => go(p.id);
    d.dataset.id = p.id;
    sb.appendChild(d);
  });
}

function go(id) {
  curPage = id;
  document.querySelectorAll('.nav-item').forEach(n => {
    n.classList.toggle('active', n.dataset.id === id);
  });
  const wrap = document.getElementById('pageWrap');
  wrap.innerHTML = '';
  const page = PAGES.find(p => p.id === id);
  if (page && page.render) {
    try { page.render(wrap); } catch (e) { wrap.innerHTML = '<div class="empty">页面渲染失败: ' + esc(e.message) + '</div>'; }
  }
}

/* ---------- 通用片段 ---------- */
function card(title, inner, extra = '') {
  return '<div class="glass card ' + extra + '">' +
    (title ? '<div class="card-title">' + title + '</div>' : '') +
    inner + '</div>';
}
function stat(label, value, sub = '', color = '') {
  const v = String(value == null ? '' : value);
  /* 没连设备时值长这样：「- MHz」「- %」「-」—— 都不该染成语义色 */
  const isEmpty = !v || !/[0-9]/.test(v);
  return '<div class="stat' + (isEmpty ? ' is-empty' : '') + '">' +
    '<div class="stat-label">' + label + '</div>' +
    '<div class="stat-value ' + color + '">' + value + '</div>' +
    (sub ? '<div class="stat-sub">' + sub + '</div>' : '') +
    '</div>';
}
function pageHead(title, desc) {
  return '<div class="page-title">' + title + '</div>' +
    '<div class="page-desc">' + desc + '</div>';
}

/* ================= 页面：总览 ================= */
async function renderOverview(wrap) {
  wrap.innerHTML = pageHead('总览', '设备状态一览') +
    '<div id="ovBody"><div class="empty"><div class="empty-ico">◌</div>读取中…</div></div>';
  const d = await call('device_info');
  const box = document.getElementById('ovBody');
  if (!box) return;
  if (!d || !d.ok) {
    box.innerHTML = card('设备', '<div class="empty"><div class="empty-ico">⊘</div>' +
      '未检测到设备<br><span style="font-size:12px">请插 USB 并开启 USB 调试</span></div>');
    log('未检测到设备', 'warn');
    return;
  }
  const memPct = d.mem.total ? Math.round(d.mem.available * 100 / d.mem.total) : 0;
  const mc = pctColor(memPct);
  box.innerHTML =
    card('设备信息',
      '<div style="font-size:26px;font-weight:800;letter-spacing:-.6px;margin-bottom:6px">' +
        esc(d.model) + '</div>' +
      '<div style="font-size:12.5px;color:var(--txt2)">Android ' + esc(d.android) +
        ' &nbsp;·&nbsp; ' + esc(d.abi) + ' &nbsp;·&nbsp; ' + esc(d.serial) +
        ' &nbsp;·&nbsp; ' + (d.root ? '<span style="color:var(--green)">已 Root</span>'
                                    : '<span style="color:var(--red)">未 Root</span>') +
      '</div>') +
    card('实时状态',
      '<div class="stat-grid">' +
        stat('可用内存', kbHuman(d.mem.available), '共 ' + kbHuman(d.mem.total), mc) +
        stat('CPU', (d.cpu_freq || '-') + ' MHz',
             (d.cpu_temp ? d.cpu_temp + '℃' : '') , tmpColor(d.cpu_temp)) +
        stat('GPU', (d.gpu || '-') + ' MHz', '', 'purple') +
        stat('电池', (d.battery.pct || '-') + '%', d.battery.status || '', 'green') +
        stat('调度策略', d.governor || '-', '', 'cyan') +
      '</div>' +
      (d.mem && d.mem.total
        ? '<div style="margin-top:16px"><div class="bar"><div class="bar-fill ' + mc +
          '" style="width:' + memPct + '%"></div></div></div>'
        : '')) +
    card('快捷操作',
      '<div class="btn-row">' +
        '<button class="btn" onclick="scanDevice()">扫描设备</button>' +
        '<button class="btn" onclick="doRefresh()">刷新数据</button>' +
        '<button class="btn orange" onclick="perfSet(\'perf\')">性能模式</button>' +
        '<button class="btn green" onclick="doDropCaches()">释放内存</button>' +
        '<button class="btn red" onclick="doReboot()">重启设备</button>' +
      '</div>' +
      '<div class="tip info" style="margin-top:14px">CPU 三簇上限：小核 1.96G / 大核 2.40G / 超大核 2.71G</div>');
  log('总览已加载', 'ok');
}

async function scanDevice() {
  toast('正在扫描设备…');
  log('正在扫描设备（会重启 adb 服务）…', 'dim');
  const r = await call('scan_device');
  if (!r || !r.ok) {
    toast('扫描失败');
    log('扫描失败', 'err');
    return;
  }
  log(r.log || '', 'dim');
  if (r.mode === 'adb') {
    toast('已连接 ' + r.serial);
    log('ADB 已连接：' + r.serial, 'ok');
  } else if (r.mode === 'fastboot') {
    toast('Fastboot 模式：' + r.serial);
    log('Fastboot 已连接：' + r.serial, 'ok');
  } else {
    toast('没有发现设备');
    log('没有发现设备：请检查 USB 线、遥控器是否开机、USB 调试是否打开', 'err');
  }
  await pollStatus();
}

async function doRefresh() { go('overview'); toast('已刷新'); }
async function doDropCaches() {
  const r = await call('drop_caches');
  if (r && r.ok) { toast('内存缓存已释放', 'ok'); log('已释放内存缓存', 'ok'); }
  else { toast('释放失败', 'err'); log('释放失败: ' + (r ? r.msg : '?'), 'err'); }
}
async function doReboot() {
  if (!await askConfirm('确定重启设备吗？')) return;
  await call('reboot_device');
  toast('已发送重启指令');
  log('已发送重启命令', 'warn');
}

/* ================= 页面：性能 ================= */
async function renderPerf(wrap) {
  wrap.innerHTML = pageHead('性能', 'CPU / GPU 频率与调度控制') +
    '<div id="perfBody"><div class="empty">读取中…</div></div>';
  const d = await call('perf_status');
  const box = document.getElementById('perfBody');
  if (!box) return;
  const p = (d && d.ok) ? d : {};
  box.innerHTML =
    card('当前状态',
      '<div class="stat-grid">' +
        stat('调度策略', p.governor || '-', '', 'cyan') +
        stat('小核上限', (p.cpu0 || '-') + ' MHz', '', 'blue') +
        stat('大核上限', (p.cpu4 || '-') + ' MHz', '', 'blue') +
        stat('超大核上限', (p.cpu7 || '-') + ' MHz', '', 'blue') +
        stat('当前频率', (p.cur || '-') + ' MHz', '', 'green') +
        stat('GPU 上限', (p.gpu || '-') + ' MHz', '', 'purple') +
      '</div>') +
    card('性能模式',
      '<div class="btn-row">' +
        '<button class="btn green" onclick="perfSet(\'save\')">省电</button>' +
        '<button class="btn" onclick="perfSet(\'bal\')">均衡</button>' +
        '<button class="btn orange" onclick="perfSet(\'perf\')">性能</button>' +
        '<button class="btn red" onclick="perfSet(\'ext\')">极速</button>' +
      '</div>' +
      '<div style="margin-top:14px;font-size:12px;color:var(--txt3);line-height:1.8">' +
        '省电：schedutil + GPU 最低 &nbsp;|&nbsp; 均衡：schedutil + GPU 最高<br>' +
        '性能：performance + 三簇拉满 &nbsp;|&nbsp; 极速：拉满 + 解温控（会热）' +
      '</div>' +
      '<div class="tip">极速模式会关闭温控保护，长时间使用请留意温度</div>');
  log('性能页已加载');
}

async function perfSet(level) {
  const names = { save: '省电', bal: '均衡', perf: '性能', ext: '极速' };
  log('切换「' + names[level] + '」模式…', 'hdr');
  toast('正在切换「' + names[level] + '」…');
  const r = await call('perf_set', level);
  if (r && r.ok) {
    toast('「' + names[level] + '」已生效', 'ok');
    log('  CPU: ' + (r.cpu0 || '?') + ' / ' + (r.cpu4 || '?') + ' / ' + (r.cpu7 || '?'), 'ok');
    log('  GPU: ' + (r.gpu || '?') + ' MHz', 'ok');
    if (curPage === 'perf') renderPerf(document.getElementById('pageWrap'));
  } else {
    toast('切换失败', 'err');
    log('切换失败: ' + (r ? r.msg : '未知'), 'err');
  }
}

/* ================= 页面：内存/虚拟内存 ================= */
async function renderMemory(wrap) {
  wrap.innerHTML = pageHead('内存 / 虚拟内存', '查看与调整内存策略') +
    '<div id="memBody"><div class="empty">读取中…</div></div>';
  const d = await call('mem_status');
  const box = document.getElementById('memBody');
  if (!box) return;
  const m = (d && d.ok) ? d : { mem: {}, swaps: [] };
  const mem = m.mem || {};
  const pct = mem.total ? Math.round(mem.available * 100 / mem.total) : 0;
  let swapRows = '';
  (m.swaps || []).forEach(s => {
    const up = s.size ? Math.round(s.used * 100 / s.size) : 0;
    swapRows += '<div class="list-row"><span class="name">' +
      (s.file.indexOf('zram') >= 0 ? 'zram（优先）' : '磁盘 swap') +
      '</span><span class="meta">' + kbHuman(s.size) + ' · 用 ' +
      kbHuman(s.used) + ' (' + up + '%) · 优先级 ' + s.prio + '</span></div>';
  });
  if (!swapRows) swapRows = '<div class="empty">未启用 swap</div>';

  box.innerHTML =
    card('内存', '<div class="stat-grid">' +
      stat('可用内存', kbHuman(mem.available),
           '共 ' + kbHuman(mem.total), pctColor(pct)) +
      stat('swap 总计', kbHuman(mem.swap_total), '', 'purple') +
      stat('swap 已用', kbHuman(mem.swap_total - mem.swap_free), '', 'orange') +
      '</div>' +
      '<div style="margin-top:16px"><div class="bar"><div class="bar-fill ' +
      pctColor(pct) + '" style="width:' + pct + '%"></div></div></div>') +
    card('swap 明细', swapRows) +
    card('虚拟内存使用倾向（swappiness）',
      '<div style="display:flex;align-items:baseline;gap:10px">' +
        '<div id="swVal" style="font-size:32px;font-weight:800;color:var(--orange)">' +
          (m.swappiness || 60) + '</div>' +
        '<div style="font-size:12px;color:var(--txt3)">/ 100（内核上限）</div>' +
      '</div>' +
      '<input type="range" class="slider" id="swSlider" min="0" max="100" value="' +
        (m.swappiness || 60) + '" oninput="document.getElementById(\'swVal\').textContent=this.value">' +
      '<div style="font-size:11.5px;color:var(--txt3);line-height:1.75;margin-top:6px">' +
        '低 = 少用虚拟内存，多用真实内存（更快，但内存紧张）<br>' +
        '高 = 积极换出到 swap（真实内存宽松，但 IO 增多）</div>' +
      '<div class="btn-row" style="margin-top:14px">' +
        '<button class="btn" onclick="applySwappiness()">应用并生效</button>' +
        '<button class="btn green" onclick="doDropCaches()">释放缓存</button>' +
      '</div>') +
    card('zram 容量',
      '<div style="font-size:16px;font-weight:700;color:var(--purple);margin-bottom:10px">' +
        (m.zram_mb || '-') + ' MB（当前）</div>' +
      '<input type="range" class="slider" id="zramSlider" min="256" max="6144" step="64" value="' +
        (m.zram_mb || 2048) + '" oninput="document.getElementById(\'zramVal\').textContent=this.value+\' MB\'">' +
      '<div id="zramVal" style="font-size:12px;color:var(--txt2)">' + (m.zram_mb || 2048) + ' MB</div>' +
      '<div class="btn-row" style="margin-top:12px">' +
        '<button class="btn purple" onclick="applyZram()">应用 zram 容量</button>' +
      '</div>' +
      '<div class="tip danger">★ 绝不要关闭 zram 后不重新开启，会导致系统卡死</div>');
  log('内存页已加载');

  const sl = document.getElementById('swSlider');
  if (sl) sl.oninput = function () {
    const v = document.getElementById('swVal');
    if (v) v.textContent = this.value;
  };
}

async function applySwappiness() {
  const el = document.getElementById('swSlider');
  if (!el) return;
  const v = parseInt(el.value, 10);
  log('设置 swappiness = ' + v + ' …', 'hdr');
  const r = await call('set_swappiness', v);
  if (r && r.ok) { toast('swappiness = ' + r.value, 'ok'); log('已生效: ' + r.value, 'ok'); }
  else { toast('设置失败', 'err'); log('设置失败: ' + (r ? r.msg : '?'), 'err'); }
}

async function applyZram() {
  const el = document.getElementById('zramSlider');
  if (!el) return;
  const mb = parseInt(el.value, 10);
  if (!await askConfirm('调整 zram 到 ' + mb + ' MB？\n期间 swap 会短暂中断约 5-10 秒。')) return;
  log('调整 zram 到 ' + mb + ' MB …', 'hdr');
  toast('正在调整 zram…');
  const r = await call('resize_zram', mb);
  if (r && r.ok) { toast('zram 已设为 ' + r.mb + ' MB', 'ok'); log('zram OK: ' + r.mb + ' MB', 'ok'); }
  else { toast('zram 调整失败', 'err'); log('失败: ' + (r ? r.msg : '?'), 'err'); }
}

/* ================= 页面：风扇/温度 ================= */
async function renderFan(wrap) {
  wrap.innerHTML = pageHead('风扇 / 温度', '硬件温度监控') +
    '<div id="fanBody"><div class="empty">读取中…</div></div>';
  const d = await call('fan_status');
  const box = document.getElementById('fanBody');
  if (!box) return;
  let rows = '';
  ((d && d.zones) || []).forEach(z => {
    rows += '<div class="list-row"><span class="name">thermal_zone' + z[0] +
      '</span><span class="meta" style="color:var(--' + tmpColor(z[1]) +
      ');font-weight:700;font-size:15px">' + z[1] + '℃</span></div>';
  });
  if (!rows) rows = '<div class="empty">读不到温度传感器</div>';
  box.innerHTML =
    card('温度', rows) +
    card('风扇状态',
      '<div style="font-size:13px;line-height:2;color:var(--txt2)">' +
      '驱动：<span style="color:var(--green)">' + esc((d && d.driver) || '-') + '</span><br>' +
      '调速方式：<span style="color:var(--cyan)">内核 thermal-engine 自动</span>' +
      '</div>' +
      '<div class="tip" style="margin-top:14px">' +
        '实测结论：本机风扇由内核 pwm-fan 驱动独占控制。<br>' +
        '· pwmchip4 ch0（风扇）export 返回 1，用户空间无法操作<br>' +
        '· cooling_device 0-22 里没有 fan 类型<br>' +
        '· 风扇由内核根据温度自动调速<br><br>' +
        '所以本工具只做温度监控，不提供「手动调速」——因为做不到。' +
      '</div>' +
      '<div class="tip danger">★ pwmchip0 ch3 是屏幕背光，绝不能碰（unexport 会黑屏）</div>' +
      '<div class="btn-row" style="margin-top:14px">' +
        '<button class="btn" onclick="renderFan(document.getElementById(\'pageWrap\'))">刷新温度</button>' +
        '<button class="btn red" onclick="doFixScreen()">黑屏急救</button>' +
      '</div>');
  log('风扇页已加载');
}

async function doFixScreen() {
  if (!await askConfirm('只有在屏幕黑掉（背光被误关）时才需要。继续？')) return;
  const r = await call('backlight_fix');
  if (r && r.ok) { toast('背光已恢复', 'ok'); log('背光已恢复: ' + (r.msg || ''), 'ok'); }
  else { toast('执行失败', 'err'); }
}

/* ================= 页面：Root/模块 ================= */
async function renderRoot(wrap) {
  wrap.innerHTML = pageHead('Root / 模块', '权限与 Magisk 管理') +
    '<div id="rootBody"><div class="empty">读取中…</div></div>';
  const [rs, ms] = await Promise.all([call('root_status'), call('list_modules')]);
  const box = document.getElementById('rootBody');
  if (!box) return;
  const r = (rs && rs.ok) ? rs : {};
  let modRows = '';
  ((ms && ms.modules) || []).forEach(m => {
    modRows += '<div class="list-row"><span class="name">' + esc(m.name) + '</span>' +
      '<span class="meta" style="color:var(--' + (m.disabled ? 'txt3' : 'green') + ')">' +
      (m.disabled ? '已停用' : '启用中') + '</span></div>';
  });
  if (!modRows) modRows = '<div class="empty">没有读到模块</div>';

  box.innerHTML =
    card('Root 状态',
      '<div class="stat-grid">' +
        stat('Root', r.has_root ? '可用' : '不可用', '', r.has_root ? 'green' : 'red') +
        stat('su 路径', '<span style="font-size:12px">' + esc(r.su_path || '未找到') + '</span>', '', 'cyan') +
        stat('Magisk', r.magisk || '-', '', 'purple') +
      '</div>' +
      '<div class="btn-row" style="margin-top:16px">' +
        '<button class="btn" onclick="renderRoot(document.getElementById(\'pageWrap\'))">重新检测</button>' +
        '<button class="btn orange" onclick="doRootAdb()">一键开启 adb root</button>' +
      '</div>') +
    card('ADB Root（只提权 adb，不改任何分区、不动数据）',
      '<div id="adbdRootBox" class="sub">正在检测…</div>' +
      '<div class="btn-row" style="margin-top:12px">' +
        '<button class="btn blue" onclick="adbdRootGo(1)">开启 adb root</button>' +
        '<button class="btn ghost" onclick="adbdRootGo(0)">恢复普通 adbd</button>' +
        '<button class="btn ghost" onclick="adbdRootRefresh()">刷新状态</button>' +
      '</div>' +
      '<div style="font-size:12.5px;color:var(--txt2);line-height:1.8;margin-top:10px">' +
      '原理：把 adbd-root 以 su 域启动（<code>--root_seclabel=u:r:su:s0</code>），只换掉 adb 服务的身份，' +
      '不写 boot / dji_apk / super，任何分区和数据都不动。<br>需要设备已经 root。' +
      '</div>') +
    card('Magisk 模块（' + ((ms && ms.modules) || []).length + '）', modRows) +
    card('说明',
      '<div style="font-size:12.5px;color:var(--txt2);line-height:1.9">' +
      '· 本工具用绝对路径 /debug_ramdisk/su —— 这是旧版所有功能失效的根因<br>' +
      '· 模块停用后需重启生效<br>' +
      '· 紧急时可在 recovery 里删 /data/adb/modules/模块名' +
      '</div>');
  log('Root 页已加载，root=' + (r.has_root ? '是' : '否'));
  adbdRootRefresh();
}

async function doRootAdb() {
  log('正在开启 adb root…', 'hdr');
  const r = await call('root_adb');
  if (r && r.ok) { toast('adb root 已开启', 'ok'); log(r.msg || 'OK', 'ok'); }
  else { toast('开启失败', 'err'); log((r && r.msg) || '失败', 'err'); }
}

/* ================= 页面：应用管理 ================= */
async function renderApps(wrap) {
  wrap.innerHTML = pageHead('应用管理', '第三方应用列表') +
    '<div id="appsBody"><div class="empty">读取中…</div></div>';
  const d = await call('list_apps');
  const box = document.getElementById('appsBody');
  if (!box) return;
  const apps = (d && d.apps) || [];
  let rows = '';
  apps.forEach(a => {
    rows += '<div class="list-row">' +
      '<span class="name">' + esc(a.pkg) + '</span>' +
      '<span style="display:flex;gap:8px;align-items:center">' +
      (a.disabled ? '<span class="meta" style="color:var(--txt3)">已停用</span>' : '') +
      '<span class="meta">v' + esc(a.version || '-') + '</span>' +
      '<button class="btn ghost sm" onclick="appPull(\'' + esc(a.pkg) + '\')">导出</button>' +
      '<button class="btn ghost sm" onclick="appUninstall(\'' + esc(a.pkg) + '\')">卸载</button>' +
      '</span></div>';
  });
  if (!rows) rows = '<div class="empty">没有第三方应用</div>';
  box.innerHTML = card('已安装应用（' + apps.length + '）',
    '<div class="list">' + rows + '</div>' +
    '<div class="btn-row" style="margin-top:14px">' +
      '<button class="btn" onclick="renderApps(document.getElementById(\'pageWrap\'))">刷新列表</button>' +
      '<button class="btn green" onclick="doInstallApk()">安装 APK</button>' +
    '</div>');
  log('应用列表: ' + apps.length + ' 个');
}

async function appPull(pkg) {
  log('导出 ' + pkg + ' …', 'hdr');
  const r = await call('pull_apk', pkg);
  if (r && r.ok) { toast('已导出', 'ok'); log('保存到: ' + r.path, 'ok'); }
  else { toast('导出失败', 'err'); log((r && r.msg) || '失败', 'err'); }
}

async function appUninstall(pkg) {
  if (!await askConfirm('确定卸载 ' + pkg + ' ?')) return;
  const r = await call('uninstall_app', pkg);
  if (r && r.ok) { toast('已卸载', 'ok'); log('卸载成功: ' + pkg, 'ok');
    renderApps(document.getElementById('pageWrap')); }
  else { toast('卸载失败', 'err'); log((r && r.msg) || '失败', 'err'); }
}

async function doInstallApk() {
  const _ap = await pickFile({ title:'选择 APK', exts:'apk' });
  const r = _ap ? await call('pick_install_apk', _ap) : { ok:false };
  if (!r || !r.ok) { if (r && r.msg) log(r.msg, 'warn'); return; }
  toast('正在安装…');
  log('安装: ' + r.path, 'hdr');
  const r2 = await call('install_apk', r.path);
  if (r2 && r2.ok) { toast('安装成功', 'ok'); log('安装成功', 'ok'); }
  else { toast('安装失败', 'err'); log((r2 && r2.msg) || '失败', 'err'); }
}

/* ================= 页面：分区备份（多机型 + adb 下载 + adb 直刷） ================= */
let partCache = [];

async function renderBackup(wrap) {
  wrap.innerHTML = pageHead('分区备份', '按机型识别分区，备份 / 下载 / 直刷') +
    '<div id="bakBody"><div class="empty">读取中…</div></div>';
  await bakRefresh();
}

function capRow(k, label, ok, hint) {
  const color = ok ? 'var(--green)' : 'var(--red)';
  const mark = ok ? '✓' : '✕';
  return '<div style="display:flex;gap:10px;align-items:baseline;font-size:13px;padding:3px 0">' +
    '<span style="color:' + color + ';width:14px">' + mark + '</span>' +
    '<span style="width:150px;color:var(--txt2)">' + esc(label) + '</span>' +
    '<span style="color:var(--txt3);font-size:12px">' + esc(hint || '') + '</span></div>';
}

async function bakRefresh() {
  const box = document.getElementById('bakBody');
  if (!box) return;
  const d = await call('partition_info');
  const prof = await call('device_profile');
  if (!d || !d.ok) {
    box.innerHTML = card('状态', '<div class="tip danger">' + esc((d && d.err) || '读取失败') + '</div>');
    return;
  }
  partCache = d.parts || [];
  const caps = d.caps || {};
  const model = d.model || ((prof && prof.model) || '未连接');

  if (!d.connected) {
    box.innerHTML = card('设备未连接',
      '<div class="tip danger">没有检测到遥控器。请用 USB 连接，或在遥控器上打开无线调试后点刷新。</div>' +
      '<div class="btn-row"><button class="btn" onclick="bakRefresh()">刷新</button></div>');
    return;
  }

  const fbName = (prof && prof.profile_name) || '';
  const soc = (prof && prof.soc) || '';
  const reasons = (d.reasons || []).map(r => '<div style="font-size:12.5px;color:var(--orange);padding:2px 0">· ' + esc(r) + '</div>').join('');

  const listRows = partCache.map(p => {
    const sz = p.size_h || (p.size ? kbHuman(p.size / 1024) : '');
    const star = p.key ? '<span style="color:var(--orange)">★</span> ' : '';
    const dlBtn = caps.backup
      ? '<button class="btn ghost" style="padding:3px 10px;font-size:12px" onclick="bakDownload(\'' + p.name + '\')">下载</button>'
      : '<span style="font-size:11.5px;color:var(--txt3)">无 root</span>';
    const flBtn = (caps.flash_adb && p.flashable)
      ? '<button class="btn red" style="padding:3px 10px;font-size:12px" onclick="bakFlash(\'' + p.name + '\')">刷入</button>'
      : '';
    return '<tr><td style="padding:5px 8px">' + star + esc(p.name) + '</td>' +
      '<td style="padding:5px 8px;color:var(--txt3);text-align:right">' + esc(sz) + '</td>' +
      '<td style="padding:5px 8px;text-align:right;white-space:nowrap">' + dlBtn + ' ' + flBtn + '</td></tr>';
  }).join('');

  box.innerHTML =
    card('机型与能力',
      '<div style="font-size:15px;font-weight:700;margin-bottom:2px">' + esc(model) + '</div>' +
      '<div style="font-size:12px;color:var(--txt3);margin-bottom:12px">' +
        esc([fbName, soc, d.byname].filter(Boolean).join(' · ')) + '</div>' +
      capRow('root', 'Root 权限', caps.root, caps.root ? '可以读写块设备' : '备份/刷写不可用') +
      capRow('by-name', '分区目录', caps.byname, d.byname || '未找到') +
      capRow('backup', '备份 / 下载分区', caps.backup, caps.backup ? 'dd 读取 + sha256 校验' : '需要 root') +
      capRow('flash_adb', 'ADB 直刷分区', caps.flash_adb, caps.flash_adb ? '不用切 fastboot，先自动备份' : '需要 root') +
      capRow('flash_fastboot', 'Fastboot 刷写', caps.flash_fastboot, caps.flash_fastboot ? 'BL 已解锁' : 'BL 未解锁，只能 getvar') +
      (reasons ? '<div style="margin-top:10px">' + reasons + '</div>' : '')) +
    card('批量操作',
      '<div class="btn-row">' +
        '<button class="btn blue" onclick="bakRefresh()">刷新</button>' +
        '<button class="btn" onclick="doBackup(false)">备份关键分区</button>' +
        '<button class="btn green" onclick="doBackup(true)">备份并拉到电脑</button>' +
        '<button class="btn ghost" onclick="openOutDir()">打开备份目录</button>' +
      '</div>' +
      '<div class="tip danger" style="margin-top:12px">' +
      '★ 每个分区都先算大小、dd 精确 count、再比 sha256，任何一步不对就报错，不会给你一个坏文件<br>' +
      '★ 下载的文件在 输出目录/partitions/，同名 .sha256 旁文件可用来以后校验</div>') +
    card('分区清单（' + partCache.length + ' 个，★=该机型关键分区）',
      '<div style="max-height:420px;overflow-y:auto">' +
      '<table style="width:100%;border-collapse:collapse;font-size:13px">' +
      '<thead><tr style="color:var(--txt3);font-size:12px">' +
      '<th style="text-align:left;padding:4px 8px">分区</th>' +
      '<th style="text-align:right;padding:4px 8px">大小</th>' +
      '<th style="text-align:right;padding:4px 8px">操作</th></tr></thead>' +
      '<tbody>' + listRows + '</tbody></table></div>' +
      (d.err ? '<div class="tip danger" style="margin-top:10px">' + esc(d.err) + '</div>' : ''));

  log('分区清单: ' + partCache.length + ' 个 · ' + model);
}

async function bakDownload(name) {
  toast('正在备份并下载 ' + name + ' …');
  log('===== 下载分区 ' + name + ' =====', 'hdr');
  const r = await call('download_partition', name, false);
  if (r && r.ok) {
    toast(name + ' 下载完成', 'ok');
    log('  ' + r.size_h + ' → ' + r.path, 'ok');
  } else {
    toast('下载失败', 'err');
    log('  失败: ' + ((r && r.msg) || '未知'), 'err');
  }
}

async function bakFlash(name) {
  const _ip = await pickFile({ title:'选择镜像文件', exts:'img' });
  const img = _ip ? { ok:true, path:_ip } : { ok:false };
  if (!img || !img.ok) return;
  if (!await askConfirm('把\n' + img.path + '\n刷进 ' + name + ' 分区？\n\n会先自动备份原分区，写入后回读校验；校验不通过会自动刷回。')) return;
  toast('正在刷入 ' + name + ' …');
  log('===== adb 直刷 ' + name + ' =====', 'hdr');
  const r = await call('flash_partition_adb', name, img.path);
  if (r && r.ok) {
    toast(name + ' 刷写完成', 'ok');
    log('  ' + r.msg, 'ok');
  } else {
    toast('刷写失败', 'err');
    log('  ' + ((r && r.msg) || '未知'), 'err');
  }
  await bakRefresh();
}

/* ================= 页面：刷机/恢复 ================= */
async function renderFlash(wrap) {
  const cm = await call('conn_mode');
  const fb = await call('fastboot_devices');
  const mode = (cm && cm.mode) || 'none';
  const isFb = mode === 'fastboot';
  const fbCount = (fb && fb.count) || 0;

  const modeCard = isFb
    ? '<div style="display:flex;align-items:center;gap:12px;padding:14px 18px;' +
      'border-radius:14px;background:rgba(255,159,10,.12);border:1px solid rgba(255,159,10,.35);' +
      'margin-bottom:14px"><span style="font-size:24px">⚡</span>' +
      '<div><div style="font-weight:700;color:var(--orange);font-size:15px">Fastboot 模式已连接</div>' +
      '<div style="font-size:12px;color:var(--txt2)">设备 ' + fbCount + ' 台 · ' +
      esc((fb && fb.devices && fb.devices[0]) || '') + '</div></div></div>'
    : (mode === 'adb'
      ? '<div class="tip info">当前是 <b>ADB 模式</b>（系统已启动）。<br>' +
        '切槽 / 解 BL 请先「进入 Fastboot」；<b>刷 Root 可以在 ADB+root 模式下直接提取 boot</b>，' +
        '也可以进 Fastboot 刷写。</div>'
      : '<div class="tip danger">未检测到设备。请插 USB 并开启调试。</div>');

  wrap.innerHTML = pageHead('刷机 / 恢复', 'Fastboot 刷写、解锁 BL、刷 Root') +
    card('连接模式', modeCard +
      '<div class="btn-row">' +
        '<button class="btn orange" onclick="toFastboot()">进入 Fastboot</button>' +
        '<button class="btn" onclick="fastbootRebootSys()">从 FB 重启到系统</button>' +
        '<button class="btn ghost" onclick="refreshFlash()">刷新状态</button>' +
      '</div>') +
    card('系统槽位（A/B 双系统）',
      '<div style="font-size:12.5px;color:var(--txt2);line-height:1.9;margin-bottom:12px">' +
      '这台遥控器是 <b>A/B 双槽</b> 设备：Android 在一个槽，另一个槽可以放第二个系统（比如鸿蒙移植包）。' +
      '切槽就等于切系统，切换不动任何数据。</div>' +
      '<div id="slotNow" style="font-size:13px;color:var(--txt3);margin-bottom:12px">读取中…</div>' +
      '<div class="btn-row" style="margin-bottom:8px">' +
        '<button class="btn blue" onclick="slotSwitchA()">一键切到 A 槽（重启→切槽→重启）</button>' +
        '<button class="btn blue" onclick="slotSwitchB()">一键切回 B 槽</button>' +
      '</div>' +
      '<div class="btn-row">' +
        '<button class="btn" onclick="slotRefresh()">刷新</button>' +
        '<button class="btn orange" onclick="slotToFastboot()">进入 Fastboot</button>' +
        '<button class="btn blue" onclick="slotSetA()">切到 A 槽</button>' +
        '<button class="btn blue" onclick="slotSetB()">切到 B 槽</button>' +
        '<button class="btn" onclick="slotRebootSys()">从 FB 重启</button>' +
      '</div>' +
      '<div class="tip info" style="margin-top:12px">' +
      '★ 系统里没有 bootctl，切槽只能在 Fastboot 里做（点上面「进入 Fastboot」）<br>' +
      '★ 切槽只改「下次从哪个槽启动」，不写任何系统文件<br>' +
      '★ 目标槽里系统起不来时，ABL 会自己回退到能用的槽（实测有效，不会变砖）</div>') +
    card('Bootloader 解锁',
      '<div class="btn-row">' +
        '<button class="btn" onclick="checkBL()">查询解锁状态</button>' +
        '<button class="btn red" onclick="doUnlock()">解锁 BL</button>' +
      '</div>' +
      '<div class="tip danger" style="margin-top:12px">' +
      '★ 解锁会清空全部数据（含照片、应用）<br>' +
      '★ 解锁后官方保修失效<br>' +
      '★ <b>本工具不提供「回锁 BL」功能</b>：DJI RC2 带大疆加密校验，' +
      '回锁会让遥控器直接变砖，只能用官方工具送修恢复。<br>' +
      '★ 如你确实需要回锁，请用 DJI 官方工具或送修，不要在本工具里尝试。</div>') +
    card('ADB 直刷分区（推荐，不用切 fastboot）',
      '<div style="font-size:12.5px;color:var(--txt2);line-height:1.9;margin-bottom:12px">' +
      '在 ADB 模式下直接 dd 写块设备：<b>先自动备份原分区 → 校验镜像大小 → 写入 → 回读 sha256 → 不一致自动刷回</b>。' +
      '需要 root。</div>' +
      '<div id="adbFlashCaps" style="font-size:12.5px;color:var(--txt3)">检查能力中…</div>' +
      '<div class="btn-row" style="margin-top:12px">' +
        '<select id="adbPart" style="width:220px;padding:9px 12px;border-radius:10px;' +
          'border:1px solid rgba(255,255,255,.1);background:rgba(0,0,0,.35);color:var(--txt);font-size:13px"></select>' +
        '<button class="btn ghost" onclick="pickImage()">选择镜像</button>' +
        '<button class="btn blue" onclick="adbFlashNow()">ADB 直刷</button>' +
        '<button class="btn ghost" onclick="initAdbFlash()">刷新</button>' +
      '</div>' +
      '<div id="imgName" style="margin-top:12px;font-size:12px;color:var(--txt3)">未选择镜像</div>' +
      '<div class="tip danger" style="margin-top:12px">' +
      '★ 镜像大小必须与分区完全一致，否则直接拒绝<br>' +
      '★ 刷 boot 会改启动链：确保镜像来自本机型，并已备份原 boot</div>') +
    card('Fastboot 刷写（需要 BL 已解锁）',
      '<div style="font-size:12.5px;color:var(--txt2);margin-bottom:12px">' +
      '选镜像 → 选目标分区 → 刷。需要设备处于 Fastboot 模式且 BL 已解锁。</div>' +
      '<div class="btn-row">' +
        '<button class="btn ghost" onclick="pickImage()">选择镜像</button>' +
        '<button class="btn red" onclick="flashBootB()">刷 boot_b</button>' +
        '<button class="btn red" onclick="flashBootA()">刷 boot_a</button>' +
        '<button class="btn orange" onclick="flashDjiApk()">刷 dji_apk</button>' +
        '<button class="btn ghost" onclick="flashVbmeta()">刷 vbmeta_a</button>' +
      '</div>' +
      '<div class="tip danger" style="margin-top:12px">' +
      '★ 刷错分区会让设备无法开机（变砖）<br>' +
      '★ 只有 dji_apk 可以安全刷回<br>' +
      '★ RC 系列 fastboot 大多只写不读：boot 提取会先试 fastboot fetch，' +
      '不支持时请回系统用 ADB+root 提取</div>') +
    card('刷 Root（Magisk 官方流程）',
      '<div style="font-size:12.5px;color:var(--txt2);margin-bottom:12px;line-height:1.9">' +
      'Magisk 的规矩是：<b>先把 boot 镜像提取出来 → 用 Magisk App 打补丁 → 再把补丁刷回去</b>。' +
      '工具帮你做第 1 步和第 4 步，第 2 步要你在遥控器上点几下。</div>' +
      '<div style="display:flex;flex-direction:column;gap:10px">' +
        '<div style="display:flex;gap:8px;align-items:center">' +
          '<span class="tag">1</span><button class="btn" onclick="rootExtract()">提取 boot 镜像</button>' +
          '<span id="rootStep1" style="font-size:12px;color:var(--txt3)">未提取</span></div>' +
        '<div style="font-size:12px;color:var(--txt3);margin-left:6px">把提取出来的 .img 传到遥控器，' +
          '打开 <b>Magisk App → 安装 → 选择并修补一个文件</b>，选它，等它生成 magisk_patched-*.img</div>' +
        '<div style="display:flex;gap:8px;align-items:center">' +
          '<span class="tag">2</span><button class="btn" onclick="rootPick()">选择补丁镜像</button>' +
          '<span id="rootStep2" style="font-size:12px;color:var(--txt3)">未选择</span></div>' +
        '<div style="display:flex;gap:8px;align-items:center">' +
          '<span class="tag">3</span><button class="btn blue" onclick="rootFlash()">刷入补丁</button>' +
          '<button class="btn red" onclick="rootRestoreNow()">恢复备份</button>' +
          '<button class="btn ghost" onclick="rootCheckEnv()">检查环境</button></div>' +
      '</div>' +
      '<div id="rootOut" style="margin-top:14px;font-size:12.5px;line-height:1.9;' +
      'color:var(--txt2)">第 1 步会顺便把原厂 boot 备份一份，变砖时能救回来。</div>' +
      '<div class="tip danger" style="margin-top:12px">' +
      '★ 当前槽自动识别（boot_a / boot_b），ADB+root 和 Fastboot 两种模式都能刷入<br>' +
      '★ Fastboot 模式先尝试 fastboot fetch 备份；机型不支持读取时会提示，' +
      '请在 ADB+root 模式下提取或自备原厂备份<br>' +
      '★ 刷错 boot 会无法开机：刷前一定要先「提取 boot 镜像」（同时就是备份）<br>' +
      '★ 变砖后按住返回键+电源键进 fastboot，用「恢复备份」或 fastboot 刷回<br>' +
      '★ 刷完必须重启，Magisk App 里能看到版本号才算成功</div>') +
    card('高级 Fastboot 命令',
      '<input id="fbCmd" type="text" placeholder="如：getvar all / oem device-info" ' +
        'style="width:100%;padding:12px 16px;border-radius:12px;border:1px solid rgba(255,255,255,.1);' +
        'background:rgba(0,0,0,.35);color:var(--txt);font-family:monospace;font-size:13px;outline:none">' +
      '<div class="btn-row" style="margin-top:12px">' +
        '<button class="btn" onclick="runFbCmd()">执行</button>' +
      '</div>');
  log('刷机页已加载，模式=' + mode);
  setTimeout(initAdbFlash, 120);
  setTimeout(slotRefresh, 200);
}

let flashImg = null;

function flashBootA() { flashPart('boot_a'); }
function flashBootB() { flashPart('boot_b'); }
function flashDjiApk() { flashPart('dji_apk'); }
function flashVbmeta() { flashPart('vbmeta_a'); }

function refreshFlash() {
  const w = document.getElementById('pageWrap');
  if (w) renderFlash(w);
}

/* ---- 系统槽位 ---- */
function slotSwitchA() { return slotSwitch('a'); }
function slotSwitchB() { return slotSwitch('b'); }

function slotSetA() { return slotSet('a'); }
function slotSetB() { return slotSet('b'); }


async function slotRefresh() {
  const el = document.getElementById('slotNow');
  if (el) el.textContent = '读取中…';
  const d = await call('slot_status');
  if (!el) return;
  if (!d || d.ok === false) { el.textContent = '读取失败：' + ((d && d.msg) || '未知'); return; }
  const modeTxt = d.mode === 'fastboot' ? 'Fastboot 模式' : (d.mode === 'adb' ? 'ADB 模式' : '未连接');
  let html = '当前槽：<b style="color:var(--txt);font-size:15px">' + (d.current ? d.current.toUpperCase() : '读不到') +
    '</b>　另一个槽：<b style="color:var(--txt)">' + (d.other ? d.other.toUpperCase() : '-') + '</b>' +
    '　连接：<b style="color:var(--txt)">' + modeTxt + '</b>';
  if (d.verified) html += '<br><span style="color:var(--txt3)">verifiedbootstate=' + esc(d.verified) + ' · flash.locked=' + esc(d.locked || '-') + '</span>';
  if (d.why) html += '<br><span style="color:var(--orange)">' + esc(d.why) + '</span>';
  el.innerHTML = html;
}

async function slotSet(t) {
  const d = await call('slot_status');
  if (d && d.mode !== 'fastboot') {
    toast('现在不在 Fastboot，切不了槽。先点「进入 Fastboot」', 'err');
    return;
  }
  const msg = '把活动槽切到 ' + t.toUpperCase() + '？' + String.fromCharCode(10, 10) +
    '只改「下次从哪个槽启动」，不写系统文件；' + String.fromCharCode(10) +
    '目标槽里系统起不来时，ABL 会自己回退到能用的槽。';
  if (!await askConfirm(msg)) return;
  const r = await call('slot_set', t);
  toast((r && r.msg) || (r && r.ok ? '已切换' : '失败'), r && r.ok ? 'ok' : 'err');
  log((r && r.msg) || '', r && r.ok ? 'ok' : 'err');
  slotRefresh();
}

async function slotSwitch(t) {
  const d = await call('slot_status');
  if (!d || d.mode === 'none') { toast('没有检测到设备', 'err'); return; }
  const lines = [
    '现在把活动槽切到 ' + t.toUpperCase() + '，然后重启？',
    '',
    '流程：重启进 Fastboot → fastboot set_active ' + t + ' → 重启。',
    '只改「下次从哪个槽启动」，不写系统文件；',
    '目标槽起不来时，ABL 会自己回退到能用的槽。'
  ];
  if (!await askConfirm(lines.join(String.fromCharCode(10)))) return;
  toast('正在切槽，别拔线…', 'warn');
  const r = await call('slot_switch', t);
  toast((r && r.msg) || (r && r.ok ? '已下发' : '失败'), r && r.ok ? 'ok' : 'err');
  log((r && r.msg) || '', r && r.ok ? 'ok' : 'err');
  const steps = (r && r.detail && r.detail.steps) || [];
  steps.forEach(function (x) { log(x, 'info'); });
}

async function slotToFastboot() {
  if (!await askConfirm('重启到 Fastboot 模式去切槽？')) return;
  const r = await call('slot_to_fastboot');
  toast((r && r.msg) || (r && r.ok ? '已下发' : '失败'), r && r.ok ? 'ok' : 'err');
  setTimeout(slotRefresh, 12000);
}

async function slotRebootSys() {
  const r = await call('slot_reboot_system');
  toast((r && r.msg) || (r && r.ok ? '已下发' : '失败'), r && r.ok ? 'ok' : 'err');
}

async function toFastboot() {
  if (!await askConfirm('重启到 Fastboot 模式？\n\n设备会断开并进入 bootloader。')) return;
  const r = await call('reboot_bootloader');
  toast(r && r.ok ? '已发送，等待设备进入 Fastboot' : '发送失败',
        r && r.ok ? 'ok' : 'err');
  log('已发送进入 fastboot 指令', 'warn');
  setTimeout(() => { if (curPage === 'flash') renderFlash(document.getElementById('pageWrap')); }, 6000);
}

async function fastbootRebootSys() {
  const r = await call('fastboot_reboot');
  toast(r && r.ok ? '已重启到系统' : '失败：' + ((r && r.msg) || ''),
        r && r.ok ? 'ok' : 'err');
}

async function checkBL() {
  const r = await call('check_bootloader');
  if (r && r.ok) {
    toast(r.unlocked ? 'BL 已解锁' : 'BL 未解锁', r.unlocked ? 'ok' : 'err');
    log('BL 状态: ' + (r.msg || ''), 'info');
  } else {
    toast('查询失败', 'err');
  }
}

async function doUnlock() {
  if (!await askConfirm('解锁 Bootloader？\n\n⚠ 会清空设备全部数据！\n⚠ 保修失效！\n\n确定继续？')) return;
  if (!await askConfirm('再确认一次：真的要解锁 BL 吗？')) return;
  log('正在解锁 BL…', 'hdr');
  const r = await call('fastboot_oem', 'unlock');
  toast(r && r.ok ? '已发送解锁指令' : '失败', r && r.ok ? 'ok' : 'err');
  log((r && r.msg) || '', 'info');
}

async function doLock() {
  toast('本工具已永久移除「回锁 BL」功能：DJI RC2 有大疆加密校验，回锁即变砖', 'err');
}

async function pickImage() {
  const _p = await pickFile({ title:'选择镜像文件', exts:'img' });
  const r = _p ? { ok:true, path:_p } : { ok:false };
  if (r && r.ok) {
    flashImg = r.path;
    const el = document.getElementById('imgName');
    if (el) el.textContent = r.path;
    log('已选镜像: ' + r.path);
  }
}

async function flashPart(part) {
  if (!flashImg) { toast('请先选择镜像', 'err'); return; }
  if (!await askConfirm('把镜像刷到 ' + part + ' ？\n\n刷错可能变砖！')) return;
  log('刷写 ' + part + ' …', 'hdr');
  toast('正在刷写…');
  const r = await call('fastboot_flash', part, flashImg);
  toast(r && r.ok ? '刷写完成' : '刷写失败', r && r.ok ? 'ok' : 'err');
  log((r && r.msg) || '', r && r.ok ? 'ok' : 'err');
}

async function runFbCmd() {
  const el = document.getElementById('fbCmd');
  if (!el || !el.value.trim()) return;
  const parts = el.value.trim().split(/ +/);
  log('$ fastboot ' + parts.join(' '), 'hdr');
  const r = await call('fastboot_command', ...parts);
  log((r && r.msg) || '(无输出)', 'dim');
}

/* ================= 页面：投屏（真机可用方案）================= */
let mirrorTimer = null;
let mirrorOn = false;

async function renderScreen(wrap) {
  const st = await call('scrcpy_status');
  let note = '';
  if (st && st.ok === false) note = st.msg || '';
  if (st && !st.scrcpy_usable && st.reason) {
    note = st.reason;
  }
  wrap.innerHTML = pageHead('投屏 / 截图', '实时画面与录屏') +
    card('实时画面（轮询截图方案）',
      '<div style="display:flex;gap:10px;flex-wrap:wrap;margin-bottom:12px">' +
        '<button class="btn green" id="mirrorBtn" onclick="toggleMirror()">开始画面</button>' +
        '<button class="btn" onclick="mirrorRefresh()">刷新一帧</button>' +
        '<button class="btn ghost" onclick="doScreenshot()">保存截图</button>' +
        '<button class="btn ghost" onclick="openOutDir()">输出目录</button>' +
      '</div>' +
      '<div id="mirrorBox" style="background:rgba(0,0,0,.35);border-radius:14px;' +
        'border:1px solid rgba(255,255,255,.08);min-height:280px;display:flex;' +
        'align-items:center;justify-content:center;overflow:hidden">' +
        '<span style="color:var(--txt3);font-size:13px">点「开始画面」预览设备屏幕</span>' +
      '</div>' +
      '<div id="mirrorHint" style="margin-top:10px;font-size:12px;color:var(--txt3)"></div>' +
      (note ? '<div class="tip">' + esc(note) + '</div>' : '')) +
    card('说明',
      '<div style="font-size:12.5px;color:var(--txt2);line-height:1.9">' +
      '· 本机实测：DJI ROM 拦截 app_process，scrcpy server 无法启动，所以不能直接用 scrcpy 投屏<br>' +
      '· 已改用 adb exec-out 轮询截图，约 0.8 秒一帧，够用于查看状态<br>' +
      '· 需要真正低延迟操控，建议用 USB 连接电脑后用电脑端工具' +
      '</div>');
  log('投屏页已加载');
}

async function fetchFrame() {
  const r = await call('screen_frame');
  const box = document.getElementById('mirrorBox');
  if (!box) return false;
  if (r && r.ok && r.data) {
    box.innerHTML = '<img src="data:image/png;base64,' + r.data +
      '" style="max-width:100%;max-height:520px;border-radius:10px;display:block">';
    const h = document.getElementById('mirrorHint');
    if (h) h.textContent = '帧大小 ' + Math.round(r.size / 1024) + ' KB · ' +
      new Date().toTimeString().slice(0, 8);
    return true;
  }
  const h = document.getElementById('mirrorHint');
  if (h) h.textContent = '取帧失败：' + ((r && r.msg) || '未知');
  return false;
}

async function mirrorRefresh() {
  await fetchFrame();
}

async function toggleMirror() {
  const btn = document.getElementById('mirrorBtn');
  if (mirrorOn) {
    mirrorOn = false;
    if (mirrorTimer) { clearTimeout(mirrorTimer); mirrorTimer = null; }
    if (btn) { btn.textContent = '开始画面'; btn.className = 'btn green'; }
    log('实时画面已停止');
    return;
  }
  mirrorOn = true;
  if (btn) { btn.textContent = '停止画面'; btn.className = 'btn red'; }
  log('实时画面已开始（约 0.8 秒一帧）', 'ok');
  const loop = async () => {
    if (!mirrorOn) return;
    await fetchFrame();
    if (mirrorOn) mirrorTimer = setTimeout(loop, 900);
  };
  loop();
}

async function stopMirrorTimer() {
  mirrorOn = false;
  if (mirrorTimer) { clearTimeout(mirrorTimer); mirrorTimer = null; }
}

async function startScrcpy(size, fps) {
  const r = await call('start_scrcpy', size, fps);
  if (r && r.ok) { toast('已启动', 'ok'); }
  else { toast((r && r.msg) || 'scrcpy 不可用', 'err'); }
}
async function recordScreen() { toast('录屏请用「保存截图」逐帧或用电脑端工具'); }
async function stopScrcpy() { await call('stop_scrcpy'); toast('已停止'); }
async function doScreenshot() {
  toast('正在截图…');
  const r = await call('screenshot');
  if (r && r.ok) { toast('已保存', 'ok'); log('截图: ' + r.path, 'ok'); }
  else { toast('截图失败', 'err'); }
}
async function openOutDir() { await call('open_out_dir'); }

/* ================= 页面：命令终端 ================= */
let termMode = 'adb';

const ADB_CMDS = [
  ['查看设备', 'devices'],
  ['设备信息', 'shell getprop ro.product.model'],
  ['内存情况', 'shell cat /proc/meminfo'],
  ['swap 列表', 'shell cat /proc/swaps'],
  ['CPU 频率', 'shell cat /sys/devices/system/cpu/cpu7/cpufreq/scaling_cur_freq'],
  ['CPU 调度', 'shell cat /sys/devices/system/cpu/cpu0/cpufreq/scaling_governor'],
  ['温度', 'shell cat /sys/class/thermal/thermal_zone40/temp'],
  ['电池', 'shell dumpsys battery'],
  ['已装模块', 'shell ls /data/adb/modules'],
  ['重启设备', 'reboot'],
  ['重启到 bootloader', 'reboot bootloader'],
  ['重启到 recovery', 'reboot recovery'],
  ['安装 APK', 'install -r __APK__'],
  ['截图', 'shell screencap -p /sdcard/shot.png'],
  ['日志尾部', 'logcat -d -t 100'],
  ['当前应用', 'shell dumpsys activity activities | grep mResumedActivity'],
];

const FB_CMDS = [
  ['查看设备', 'devices'],
  ['查询解锁状态', 'getvar unlocked'],
  ['查询全部变量', 'getvar all'],
  ['解锁 BL', 'flashing unlock'],
  ['OEM 信息', 'oem device-info'],
  ['刷 boot_a', 'flash boot_a __IMG__'],
  ['刷 boot_b', 'flash boot_b __IMG__'],
  ['刷 dji_apk', 'flash dji_apk __IMG__'],
  ['刷 vbmeta_a', 'flash vbmeta_a __IMG__'],
  ['临时启动镜像', 'boot __IMG__'],
  ['重启到系统', 'reboot'],
  ['重启到 recovery', 'reboot recovery'],
  ['擦除 misc', 'erase misc'],
];

async function renderTerm(wrap) {
  wrap.innerHTML = pageHead('命令终端', '直接向遥控器发送 ADB / Fastboot 命令') +
    card('模式',
      '<div class="term-tabs">' +
        '<button class="term-tab' + (termMode === 'adb' ? ' on' : '') +
          '" id="tabAdb" onclick="setTermMode(\'adb\')">ADB 命令</button>' +
        '<button class="term-tab' + (termMode === 'fastboot' ? ' on' : '') +
          '" id="tabFb" onclick="setTermMode(\'fastboot\')">Fastboot 命令</button>' +
      '</div>' +
      '<div class="term-hint" id="termHint"></div>') +
    card('执行',
      '<textarea id="termInput" class="term-input" spellcheck="false" ' +
        'placeholder="在此输入命令，不用带 adb / fastboot 前缀…"></textarea>' +
      '<div class="btn-row" style="margin-top:12px">' +
        '<button class="btn blue" onclick="runTerm()">执行命令</button>' +
        '<button class="btn ghost" onclick="clearTermOut()">清空输出</button>' +
      '</div>' +
      '<pre id="termOut" class="term-out"></pre>') +
    card('常用命令',
      '<div id="termChips" class="term-chips"></div>');
  renderTermChips();
  updateTermHint();
}

function setTermMode(m) {
  termMode = m;
  const a = document.getElementById('tabAdb');
  const b = document.getElementById('tabFb');
  if (a) a.classList.toggle('on', m === 'adb');
  if (b) b.classList.toggle('on', m === 'fastboot');
  renderTermChips();
  updateTermHint();
}

function updateTermHint() {
  const el = document.getElementById('termHint');
  if (!el) return;
  el.innerHTML = termMode === 'adb'
    ? '当前：ADB 模式 · 设备需正常开机并被识别（adb devices 能看到）'
    : '当前：Fastboot 模式 · 设备需进入 bootloader（adb reboot bootloader）';
}

function renderTermChips() {
  const box = document.getElementById('termChips');
  if (!box) return;
  const list = termMode === 'adb' ? ADB_CMDS : FB_CMDS;
  box.innerHTML = list.map((it, i) =>
    '<button class="chip" onclick="useTermChip(' + i + ')">' +
      esc(it[0]) + '</button>').join('');
}

function useTermChip(i) {
  const list = termMode === 'adb' ? ADB_CMDS : FB_CMDS;
  const it = list[i];
  if (!it) return;
  const inp = document.getElementById('termInput');
  if (!inp) return;
  inp.value = it[1];
  inp.focus();
  toast('已填入：' + it[0], 'info');
}

async function runTerm() {
  const inp = document.getElementById('termInput');
  const out = document.getElementById('termOut');
  if (!inp || !out) return;
  const cmd = (inp.value || '').trim();
  if (!cmd) { toast('请输入命令', 'warn'); return; }
  out.textContent += '\n> ' + cmd + '\n';
  out.scrollTop = out.scrollHeight;
  out.textContent += '执行中…\n';
  const r = await call(termMode === 'adb' ? 'adb_cmd' : 'fb_cmd', cmd);
  let txt = '';
  if (r && r.ok) {
    txt = (r.out || '') + (r.err ? '\n[stderr] ' + r.err : '');
    if (!txt.trim()) txt = '(无输出，执行成功)';
  } else if (r) {
    txt = '退出码: ' + r.code + '\n' +
          (r.out || '') + (r.err ? '\n[stderr] ' + r.err : '');
    if (!(r.out || r.err)) txt += (r.msg || '(无输出)');
  } else {
    txt = '(调用失败)';
  }
  // 把"执行中…"替换掉
  out.textContent = out.textContent.replace(/执行中…\n$/, '');
  out.textContent += txt + '\n';
  out.scrollTop = out.scrollHeight;
}

function clearTermOut() {
  const out = document.getElementById('termOut');
  if (out) out.textContent = '';
}

/* ================= 页面：工具 ================= */
async function renderTools(wrap) {
  wrap.innerHTML = pageHead('实用工具', '常用调试功能') +
    card('快捷操作',
      '<div class="btn-row">' +
        '<button class="btn" onclick="dumpInfo()">导出系统信息</button>' +
        '<button class="btn green" onclick="showLogcat()">查看日志</button>' +
        '<button class="btn purple" onclick="wirelessAdb()">无线 ADB</button>' +
        '<button class="btn orange" onclick="stayAwake()">屏幕常亮</button>' +
        '<button class="btn ghost" onclick="cleanTmp()">清理临时文件</button>' +
      '</div>') +
    card('自定义命令',
      '<input id="cmdInput" type="text" placeholder="输入 shell 命令…" ' +
        'style="width:100%;padding:12px 16px;border-radius:12px;border:1px solid rgba(255,255,255,.1);' +
        'background:rgba(0,0,0,.35);color:var(--txt);font-family:monospace;font-size:13px;outline:none">' +
      '<div class="btn-row" style="margin-top:12px">' +
        '<button class="btn red" onclick="runCmd(true)">以 root 执行</button>' +
        '<button class="btn" onclick="runCmd(false)">普通执行</button>' +
      '</div>') +
    card('危险操作',
      '<div class="btn-row">' +
        '<button class="btn red" onclick="doReboot()">重启设备</button>' +
        '<button class="btn orange" onclick="toRecovery()">重启到 recovery</button>' +
      '</div>');
  log('工具页已加载');
  const inp = document.getElementById('cmdInput');
  if (inp) inp.addEventListener('keydown', e => { if (e.key === 'Enter') runCmd(true); });
}

async function runCmd(root) {
  const inp = document.getElementById('cmdInput');
  if (!inp || !inp.value.trim()) return;
  const cmd = inp.value.trim();
  log('$ ' + cmd, 'hdr');
  const r = await call('run_shell', cmd, root);
  if (r && r.out) {
    r.out.split('\n').slice(0, 40).forEach(l => log('  ' + l, 'dim'));
  } else {
    log('  (无输出)', 'dim');
  }
}
async function dumpInfo() {
  const r = await call('dump_info');
  if (r && r.ok) { toast('已保存', 'ok'); log('系统信息: ' + r.path, 'ok'); }
  else toast('导出失败', 'err');
}
async function showLogcat() {
  const r = await call('logcat_tail');
  if (r && r.out) r.out.split('\n').slice(-30).forEach(l => log(l, 'dim'));
  else toast('读取失败', 'err');
}
async function wirelessAdb() {
  const r = await call('wireless_adb');
  if (r && r.ok) { toast('IP: ' + r.ip, 'ok'); log('无线调试: adb connect ' + r.ip + ':5555', 'ok'); }
  else { toast('获取失败', 'err'); log((r && r.msg) || '失败', 'err'); }
}
async function stayAwake() {
  const r = await call('stay_awake');
  toast(r && r.ok ? '屏幕常亮已开启' : '失败', r && r.ok ? 'ok' : 'err');
}
async function cleanTmp() {
  const r = await call('clean_tmp');
  toast(r && r.ok ? '临时文件已清理' : '失败', r && r.ok ? 'ok' : 'err');
}
async function toRecovery() {
  if (!await askConfirm('重启到 recovery？')) return;
  await call('reboot_recovery');
  toast('已发送');
}

/* ================= 页面：原厂恢复 ================= */
async function renderRestore(wrap) {
  wrap.innerHTML = pageHead('原厂恢复', '把 DJI 砍掉的东西要回来：完整设置、谷歌套件、导航条') +
    '<div id="rsBody"><div class="empty"><div class="empty-ico">◌</div>读取中…</div></div>';
  await refreshRestore();
}

async function refreshRestore() {
  const box = document.getElementById('rsBody');
  if (!box) return;
  const r = await call('restore_all_status');
  if (!r || !r.ok) {
    box.innerHTML = '<div class="empty">读取失败：' + esc((r && r.msg) || '没有连接设备') + '</div>';
    return;
  }
  box.innerHTML = rsSettingsCard(r.settings) + rsGmsCard(r.gms) + rsNavCard(r.navbar);
}

function rsSettingsCard(s) {
  if (!s) return '';
  const tag = s.which === 'full'
    ? '<span class="pill ok">完整版</span>'
    : (s.which === 'dpad' ? '<span class="pill warn">DJI 精简版</span>'
                          : '<span class="pill">未识别</span>');
  let body = '<div style="margin-top:6px">' +
    kv('当前设置', tag, true) +
    kv('完整版 Settings', s.full_present ? ('有 · v' + (s.full_version || '?')) : '这台没有') +
    kv('精简版 dpad_settings', s.dpad_present ? (s.dpad_path || '在') : '不在') +
    '</div>' +
    '<div class="tip">' + esc(s.detail || '') + '</div>';

  if (s.which === 'dpad' && s.full_present) {
    body += '<div class="btn-row" style="margin-top:12px">' +
      '<button class="btn green" onclick="doSettingsRestore()">恢复成完整设置</button>' +
      '</div>' +
      '<div class="tip">做法是把 vendor 里那个顶掉它的 apk 改个名，不写系统分区。' +
      '随时能改回来。</div>';
  } else if (s.which === 'full' && s.dpad_present) {
    body += '<div class="btn-row" style="margin-top:12px">' +
      '<button class="btn ghost" onclick="doSettingsRevert()">改回 DJI 精简版</button>' +
      '</div>' +
      '<div class="tip">改回去会丢掉「指南针校准」「证书信息」这两项 DJI 自带的页面。</div>';
  }
  return card('系统设置', body);
}

function rsGmsCard(g) {
  if (!g) return '';
  const items = (g.items || []).map(it =>
    '<div class="kv">' +
      '<span class="k">' + esc(it.name) + '</span>' +
      '<span class="v">' + (it.installed
        ? '<span class="pill ok">已装 ' + esc(it.version || '') + '</span>'
        : '<span class="pill">没装</span>') + '</span>' +
    '</div>').join('');
  let body = '<div style="margin-top:6px">' + items + '</div>' +
    (g.abi ? '<div class="tip">设备 ABI：' + esc(g.abi) + '</div>' : '');

  body += '<div class="btn-row" style="margin-top:12px">' +
    '<button class="btn green" onclick="doGmsInstall()">从自带仓库安装</button>' +
    '<button class="btn" onclick="doGmsPickDir()">从文件夹安装</button>' +
    '</div>' +
    '<div class="tip">装的时候会带 <code>--abi arm64-v8a</code>，DJI 给 PMS 打了补丁，' +
    '不加这个会报 Error deriving application ABI。三个包的顺序是 GSF → GmsCore → Phonesky。</div>';
  return card('谷歌套件', body);
}

function rsNavCard(n) {
  if (!n) return '';
  const overlays = (n.overlays || []).length
    ? n.overlays.map(o => '<div class="hint mono">' + esc(o) + '</div>').join('')
    : '<div class="tip">没有额外 overlay</div>';
  let body = '<div style="margin-top:6px">' +
    kv('导航模式', esc(n.mode_text || n.mode || '未知')) +
    kv('小白条高度', n.height_px ? (n.height_px + ' px') : '未取到（导航条没起来）') +
    '</div>' +
    '<div class="tip">' + esc(n.hint || '') + '</div>' +
    '<div class="sec-title">已挂 overlay</div>' + overlays +
    '<div class="btn-row" style="margin-top:12px">' +
      '<input id="navH" type="text" value="24" ' +
        'style="width:90px;padding:10px 12px;border-radius:10px;' +
        'border:1px solid rgba(255,255,255,.1);background:rgba(0,0,0,.35);' +
        'color:var(--txt);font-size:13px;outline:none">' +
      '<button class="btn" onclick="doNavSet()">设小白条高度(dp)</button>' +
    '</div>';
  return card('导航条 / 小白条', body);
}

async function doSettingsRestore() {
  if (!await askConfirm('恢复成完整设置？只改 apk 名字，不写系统分区，随时能改回来。')) return;
  const r = await call('settings_restore');
  toast(r && r.ok ? '已恢复' : ('失败：' + ((r && r.msg) || '')), r && r.ok ? 'ok' : 'err');
  log((r && r.msg) || '', r && r.ok ? 'ok' : 'err');
  await refreshRestore();
}

async function doSettingsRevert() {
  if (!await askConfirm('改回 DJI 精简版？指南针校准和证书这两页会跟着消失。')) return;
  const r = await call('settings_revert');
  toast(r && r.ok ? '已还原' : ('失败：' + ((r && r.msg) || '')), r && r.ok ? 'ok' : 'err');
  await refreshRestore();
}

async function doGmsInstall() {
  if (!await askConfirm('装谷歌套件？会占大约 100MB，装完重启一次。')) return;
  toast('安装中，可能要两三分钟…');
  const r = await call('gms_install', '');
  if (r && r.log) r.log.forEach(l => log('  ' + l, 'dim'));
  toast(r && r.ok ? '装好了，重启生效' : ('失败：' + ((r && r.msg) || '')), r && r.ok ? 'ok' : 'err');
  log((r && r.msg) || '', r && r.ok ? 'ok' : 'err');
  await refreshRestore();
}

async function doGmsPickDir() {
  const d = await call('gms_pick_dir');
  if (!d || !d.path) return;
  log('选中的目录: ' + d.path, 'dim');
  const r = await call('gms_install', d.path);
  if (r && r.log) r.log.forEach(l => log('  ' + l, 'dim'));
  toast(r && r.ok ? '装好了' : ('失败：' + ((r && r.msg) || '')), r && r.ok ? 'ok' : 'err');
  await refreshRestore();
}

async function doNavSet() {
  const el = document.getElementById('navH');
  const v = el ? el.value.trim() : '24';
  const r = await call('navbar_set', v);
  toast(r && r.ok ? (r.msg || '已写入') : ('失败：' + ((r && r.msg) || '')),
        r && r.ok ? 'ok' : 'err');
  if (r && r.out) log(r.out, 'dim');
  await refreshRestore();
}

/* ================= 页面：眼镜投屏 ================= */
const GG_MODEL = {
  goggles3: 'DJI Goggles 3',
  goggles2: 'DJI Goggles 2',
  integra:  'DJI Goggles Integra',
  n3:       'DJI Goggles N3',
  unknown:  '认不出型号（DJI USB 设备）',
};

async function renderGoggles(wrap) {
  call('goggles_prewarm');
  wrap.innerHTML = pageHead('眼镜投屏',
    '把电脑画面送进 DJI 眼镜；G3 改模拟（改固件）单独一栏') +
    '<div id="ggBody"><div class="empty"><div class="empty-ico">◌</div>读取中…</div></div>';
  await refreshGoggles();
}

async function refreshGoggles() {
  const box = document.getElementById('ggBody');
  if (!box) return;
  const r = await call('goggles_status');
  if (!r || !r.ok) {
    box.innerHTML = '<div class="empty">读取失败：' + esc((r && r.msg) || '没有响应') + '</div>';
    return;
  }
  box.innerHTML = ggDeviceCard(r.goggles) + ggStreamCard() + '<div id="ggG3Box">' + ggG3Card() + '</div>' + ggToolsCard(r.tools) +
                  ggAnalogCard() + ggHowCard() + ggWarnCard();
  ggRefreshStream();
  ggG3Refresh();
}

function ggDeviceCard(g) {
  let body;
  if (!g || !g.found) {
    body = '<div class="tip">没认到眼镜。眼镜用 USB-C 线插在电脑上，然后点下面的「重新检测」。' +
           '<br>注意：眼镜如果是先开机再插线，USB 口会停在手机模式，电脑看不到——' +
           '把眼镜关机再插着线开机就行。</div>';
  } else {
    const rows = (g.items || []).map(function (it) {
      const m = GG_MODEL[it.model] || it.model;
      return kv(it.name || 'DJI 设备', esc(m) +
        '<span style="color:var(--txt3);font-size:11.5px"> · ' + esc(it.status || '') + '</span>');
    }).join('');
    body = '<div style="margin-top:6px">' + rows + '</div>';
  }
  const head = g && g.found
    ? '<span class="pill ok">已连接</span>'
    : '<span class="pill warn">未检测到</span>';
  return card('眼镜',
    kv('状态', head) + body +
    '<div class="btn-row"><button class="btn" onclick="refreshGoggles()">重新检测</button></div>',
    '插上 USB 就会自动认型号');
}

/* ---------- 推流（G2 / Integra）：采集 + 编码 + USB 都在我们自己这边 ---------- */

const GG_FPS = [60, 75, 90, 100];
const GG_BR = [8, 12, 16, 20, 24, 30, 40];

function ggStreamCard() {
  const fps = GG_FPS.map(function (v) {
    return '<option value="' + v + '"' + (v === 90 ? ' selected' : '') + '>' + v + '</option>';
  }).join('');
  const br = GG_BR.map(function (v) {
    return '<option value="' + v + '"' + (v === 24 ? ' selected' : '') + '>' + v + ' Mbps</option>';
  }).join('');
  const inner =
    '<div id="ggsBody"><div class="tip">正在读取推流环境…</div></div>' +
    '<div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin-top:10px">' +
      '<label style="font-size:12px;color:var(--txt3)">帧率</label>' +
      '<select id="ggsFps" class="btn ghost" style="padding:4px 8px">' + fps + '</select>' +
      '<label style="font-size:12px;color:var(--txt3)">码率</label>' +
      '<select id="ggsBr" class="btn ghost" style="padding:4px 8px">' + br + '</select>' +
      '<label style="font-size:12px;color:var(--txt3)">显示器</label>' +
      '<input id="ggsDisp" value="0" style="width:46px;padding:4px 6px;border-radius:8px;border:1px solid var(--line2);background:transparent;color:inherit">' +
    '</div>' +
    '<div class="btn-row" style="margin-top:10px">' +
      '<button class="btn primary" onclick="ggStartStream()">开始推流</button>' +
      '<button class="btn ghost" onclick="ggStopStream()">停止</button>' +
      '<button class="btn ghost" onclick="ggRefreshStream()">刷新状态</button>' +
    '</div>' +
    '<div class="tip" style="margin-top:8px">G2 / Integra 走这条；G3 的原厂固件不收这条通道，见下面「G3 改模拟」。</div>';
  return card('投屏到眼镜（G2 / Integra）', inner, '自家管线');
}

function ggG3Card() {
  const st = window.__g3 || {};
  let rows = kv('接收状态', st.running ? '<span class="pill ok">接收中</span>' : '<span class="pill">未开始</span>');
  rows += kv('USB 网卡', st.adapter ? esc(st.adapter) : '没找到（先关眼镜再插线开机）');
  rows += kv('ffplay', st.ffplay_ok ? '<span class="pill ok">已就绪</span>' : '<span class="pill">缺 ffplay.exe</span>');
  if (st.frames) rows += kv('已收帧', st.frames + ' 帧 · ' + st.mb + ' MB');
  if (st.err) rows += kv('错误', '<span class="pill warn">' + esc(st.err) + '</span>');
  const inner = '<div id="ggG3Pic" style="margin:10px 0;text-align:center">' +
      (st.running ? '<img id="ggG3Img" style="max-width:100%;border-radius:10px" />' : '<div class="tip">点下面「开始接收画面」，眼镜里出现画面后会贴到这里。</div>') +
    '</div>' + rows +
    '<div class="btn-row">' +
      '<button class="btn" onclick="ggG3Start()">开始接收画面</button>' +
      '<button class="btn ghost" onclick="ggG3Stop()">停止</button>' +
      '<button class="btn ghost" onclick="ggG3Refresh()">刷新状态</button>' +
    '</div>' +
    tip('这条路是眼镜自己的 USB 网卡：电脑设成 192.168.60.1，眼镜 192.168.60.2 往 9003 端口回 H.264。原来是 C# 写的，这里用 Python 重写了一遍，不装别人的程序。');
  return card('投屏到眼镜（G3 · 实时画面）', inner, 'Goggles 3 的 USB 网口');
}

async function ggG3Refresh() {
  const r = await call('goggles_g3_live_status');
  if (!r || !r.ok) { log('G3 状态读取失败', 'warn'); return; }
  window.__g3 = r;
  const box = document.getElementById('ggG3Box');
  if (box) box.innerHTML = ggG3Card();
}

let G3_TIMER = null;
function ggG3Tick() {
  const img = document.getElementById('ggG3Img');
  if (!img) { clearInterval(G3_TIMER); G3_TIMER = null; return; }
  call('goggles_g3_frame').then(r => {
    if (r && r.ok && r.jpeg) img.src = 'data:image/jpeg;base64,' + r.jpeg;
  }).catch(() => {});
}

async function ggG3Start() {
  const r = await call('goggles_g3_live_start');
  toast(r && r.ok ? (r.msg || '已开始') : ((r && r.msg) || '启动失败'), r && r.ok ? 'ok' : 'warn');
  setTimeout(() => { ggG3Refresh(); if (r && r.ok && !G3_TIMER) G3_TIMER = setInterval(ggG3Tick, 120); }, 800);
}

async function ggG3Stop() {
  const r = await call('goggles_g3_live_stop');
  if (G3_TIMER) { clearInterval(G3_TIMER); G3_TIMER = null; }
  toast(r && r.ok ? '已停止' : '停止失败', r && r.ok ? 'ok' : 'warn');
  setTimeout(ggG3Refresh, 500);
}

async function ggRefreshStream() {
  const box = document.getElementById('ggsBody');
  if (!box) return;
  const r = await call('goggles_stream_status');
  if (!r || !r.ok) { box.innerHTML = '<div class="tip">读不到推流状态</div>'; return; }
  const pill = function (on, txt) {
    return '<span class="pill" style="margin-left:6px">' + txt + '</span>';
  };
  let rows = kv('推流', r.running ? '进行中 · ' + r.uptime + 's' : '未开始');
  rows += kv('采集编码', r.encoder ? esc(r.encoder) : (r.ffmpeg_ok ? '<span class="pill ok">自动挑硬件编码</span>' : '未识别（需要 ffmpeg）'));
  rows += kv('USB 驱动', r.dll_ok ? '已就绪' : '缺 libusb0_device.dll');
  rows += kv('ffmpeg', r.ffmpeg_ok ? esc(r.ffmpeg) : '没找到');
  rows += kv('推流组件', r.vendor_ok ? '已内嵌' : ('加载失败：' + esc(r.vendor_err || '')));
  if (r.running) {
    rows += kv('已发帧', String(r.frames || 0));
    if (r.last) rows += kv('最近', esc(String(r.last).slice(0, 70)));
  }
  if (r.error) rows += kv('错误', '<span style="color:#ff9b9b">' + esc(r.error) + '</span>');
  box.innerHTML = rows + (r.supported && r.supported.g2
    ? '<div class="tip" style="margin-top:8px">前提都齐了，接上眼镜点「开始推流」。' +
      '眼镜里进 More → DJI Virtual Flight 就能看到画面。</div>'
    : '<div class="tip" style="margin-top:8px">还差东西：' +
      (!r.ffmpeg_ok ? '没有 ffmpeg（放一个 ffmpeg.exe 到内置目录）；' : '') +
      (!r.dll_ok ? '没有 DJI USB 驱动（装一次 DJI Assistant 2）；' : '') +
      (!r.vendor_ok ? '推流组件没起来；' : '') + '</div>');
}

async function ggStartStream() {
  const fps = parseInt((document.getElementById('ggsFps') || {}).value || '90', 10);
  const br = parseInt((document.getElementById('ggsBr') || {}).value || '24', 10);
  const disp = parseInt((document.getElementById('ggsDisp') || {}).value || '0', 10);
  const r = await call('goggles_stream_start', disp, fps, br, true, '');
  toast((r && r.msg) || '已发送开始命令', r && r.ok ? 'ok' : 'warn');
  setTimeout(ggRefreshStream, 800);
}

async function ggStopStream() {
  const r = await call('goggles_stream_stop');
  toast((r && r.msg) || '已停止', r && r.ok ? 'ok' : 'warn');
  setTimeout(ggRefreshStream, 500);
}

function ggToolsCard(list) {
  if (!list || !list.length) return '';
  const cards = list.map(function (t) {
    const fit = t.applies
      ? '<span class="pill ok">适用于当前眼镜</span>'
      : '<span class="pill">通用</span>';
    const inst = t.installed
      ? '<span class="pill ok">已安装</span>'
      : (t.bundled ? '<span class="pill ok">安装包已内置</span>' : '<span class="pill warn">未内置</span>');
    const sup = (t.supports || []).map(function (k) { return GG_MODEL[k] || k; }).join(' / ');
    const btns = [];
    if (t.installed) {
      btns.push('<button class="btn" onclick="ggLaunch(\'' + t.key + '\')">启动</button>');
      btns.push('<button class="btn" onclick="ggDir(\'' + t.key + '\')">打开目录</button>');
    } else if (t.bundled) {
      btns.push('<button class="btn" onclick="ggInstall(\'' + t.key + '\')">一键安装</button>');
      btns.push('<button class="btn ghost" onclick="ggDir(\'' + t.key + '\')">看安装包</button>');
    } else {
      btns.push('<button class="btn" onclick="ggDownload(\'' + t.key + '\')">打开下载页</button>');
    }
    btns.push('<button class="btn ghost" onclick="ggRepo(\'' + t.key + '\')">源码</button>');
    const sizeLine = t.bundled
      ? kv('内置大小', esc(t.bundle_mb + ' MB'))
      : kv('内置', '<span style="color:#ffb74d">没有，放一个到内置目录就自动认</span>');
    return card(t.name,
      kv('许可', esc(t.license)) +
      kv('支持的眼镜', esc(sup)) +
      kv('状态', inst) +
      kv('适配', fit) + sizeLine +
      (t.exe ? kv('本机路径', '<span class="mono" style="font-size:11.5px">' + esc(t.exe) + '</span>') : '') +
      '<div class="tip" style="margin-top:8px">' + esc(t.note) + '</div>' +
      '<div class="btn-row">' + btns.join('') + '</div>',
      t.installed ? '已就绪' : (t.bundled ? '点「一键安装」就行' : '没内置，点「打开下载页」'));
  }).join('');
  return cards + card('内置目录',
    '<div class="tip">工具箱里带的安装包都在这里，放进去的 exe 会自动被认出来。' +
    'Shramko 的新版作者是走邮件发放的，你自己下到以后丢进这个目录，本页就会显示「安装包已内置」。</div>' +
    '<div class="btn-row"><button class="btn" onclick="ggPayload()">打开内置目录</button></div>',
    '自带 Goggles Bridge 安装包');
}

function ggAnalogCard() {
  return card('G3 改模拟（改固件）',
    '<div class="tip" style="margin-bottom:10px">这是<b>另一件事</b>：让 Goggles 3 直接收模拟图传（CVBS/FM），' +
    '不是投屏。要动眼镜固件/射频，跟上面两个投屏工具无关。</div>' +
    '<div style="line-height:1.9;font-size:13px">' +
    '<b>Visor（Analog VRX，Beta）</b> — 把 G3 自己的射频硬件改成模拟接收，不用外挂接收模块。' +
    '眼镜 USB 连电脑，他们的软件从服务端下发安装；目前是试验阶段，没有公开发售。<br>' +
    '<b>OpenDJI</b> — 开源研究框架（Goggles 3 <span class="mono">ZV902</span> / N3 <span class="mono">ZV300</span>），' +
    '含 ADB root、Sparrow2 5.8G SDR、模拟 FM/CVBS 解调、固件矩阵等文档，<b>已内置在本地</b>。' +
    '</div>' +
    '<div class="btn-row">' +
    '<button class="btn" onclick="ggVisor()">Visor 官网</button>' +
    '<button class="btn ghost" onclick="ggPayload()">打开内置目录（含 OpenDJI）</button>' +
    '</div>' +
    '<div class="tip" style="margin-top:10px">只对自己名下的眼镜做；OpenDJI 明确是<b>只收不发</b>' +
    '（发射寄存器在软件层被硬锁）。刷之前先把固件版本记下来，DJI 有可能在新固件里堵这个口子。</div>',
    '另一码事：动的是固件');
}

function ggHowCard() {
  return card('怎么用',
    '<div class="tip" style="margin-bottom:8px">两个工具的套路一样：眼镜 USB 线插电脑，' +
    '电脑端跑程序，画面走 USB 进眼镜；眼镜那边显示就是你电脑的屏幕。</div>' +
    '<div style="line-height:1.9;font-size:13px">' +
    '<b>1.</b> 眼镜用原装 USB-C 线接到电脑（别用充电线、别插 Hub）<br>' +
    '<b>2.</b> 打开对应工具，点 Start / 开始<br>' +
    '<b>3.</b> 第一次会装 USB 驱动，Windows 会弹一次确认，允许<br>' +
    '<b>4.</b> 电脑屏幕就进眼镜了；这时开模拟器（Liftoff / VelociDrone / TRYP / Uncrashed 都行）<br>' +
    '<b>5.</b> Goggles 3 的头部追踪会按 100Hz 送到 opentrack（UDP 4242），模拟器里就能转头<br>' +
    '<b>6.</b> 用完点 Stop，眼镜会自己回到 DJI 界面' +
    '</div>' +
    '<div class="tip" style="margin-top:10px">画面默认 1920×1080，Goggles 3 大概 100 帧；' +
    '延迟在 Windows 上实测十几毫秒级（工具官方数据）。</div>');
}

function ggWarnCard() {
  return card('要知道的',
    '<div style="line-height:1.85;font-size:12.5px;color:var(--txt3)">' +
    '· 两个工具都是<b>免费开源</b>的，不用买、不用破解，认许可就行：' +
    'Shramko Goggles Link 是 AGPL-3.0，Goggles Bridge 是 GPL-3.0<br>' +
    '· Shramko 在 Goggles 3 上会在眼镜里起一个接收端（USB-debug root），' +
    '<b>不写 /system</b>；结束会话后 SELinux 会恢复 enforcing<br>' +
    '· 眼镜断电就结束 root 会话；想彻底清掉，跑一次工具的 <span class="mono">--uninstall</span><br>' +
    '· 装 Shramko 之前把 DJI Assistant 2 关掉，它会把眼镜的 USB 独占<br>' +
    '· 投屏工具是<b>随工具箱一起发的</b>，装了就能直接用；G3 改模拟要动眼镜固件，单独一栏说明' +
    '</div>');
}

async function ggDownload(key) {
  const r = await call('goggles_open_download', key);
  toast((r && r.msg) || '已打开', r && r.ok ? 'ok' : 'err');
}
async function ggRepo(key) {
  const r = await call('goggles_open_repo', key);
  toast((r && r.msg) || '已打开', r && r.ok ? 'ok' : 'err');
}
async function ggLaunch(key) {
  const r = await call('goggles_launch', key);
  toast((r && r.msg) || '已启动', r && r.ok ? 'ok' : 'err');
}
async function ggInstall(key) {
  const r = await call('goggles_install', key);
  toast((r && r.msg) || '已开始安装', r && r.ok ? 'ok' : 'err');
}
async function ggPayload() {
  const r = await call('goggles_open_payload');
  toast((r && r.msg) || '', r && r.ok ? 'ok' : 'err');
}
async function ggVisor() {
  const r = await call('goggles_visor');
  toast((r && r.msg) || '已打开', r && r.ok ? 'ok' : 'err');
}
async function ggDir(key) {
  const r = await call('goggles_open_dir', key);
  toast((r && r.msg) || '', r && r.ok ? 'ok' : 'err');
}

/* ================= 页面：关于 ================= */
async function renderAbout(wrap) {
  const info = await call('hello');
  const ver = (info && info.ver) || '6.29';
  const author = (info && info.author) || '软糖布丁';
  wrap.innerHTML = pageHead('关于', '版本信息、作者与免责声明') +
    card('软件信息',
      '<div style="display:flex;align-items:center;gap:14px">' +
        '<img src="assets/favicon.ico?v=1" width="46" height="46" alt="" ' +
             'style="border-radius:12px;flex:0 0 auto;box-shadow:0 8px 22px -10px rgba(94,106,210,.9)">' +
        '<div style="min-width:0">' +
          '<div style="font-size:19px;font-weight:620;letter-spacing:-.02em">' +
            esc((info && info.name) || 'RC 搞机工具箱') + '</div>' +
          '<div style="font-size:12.5px;color:var(--txt2);margin-top:3px">' +
            'v' + esc(ver) + '　·　作者 ' + esc(author) + '</div>' +
        '</div>' +
      '</div>' +
      '<div class="tip" style="margin-top:14px">' +
        '给 DJI 遥控器（RC 2 / RC Pro / RC 1 / RC Plus / RC Pro 2）用的电脑端工具：' +
        '分区备份、ADB 直刷、投屏点按、无人机调参、A/B 槽切换。' +
      '</div>') +
    card('链接',
      '<div class="btn-row">' +
        '<button class="btn" onclick="openUrl(\'https://github.com/456erddgr/rc-gaoji-toolbox\')">GitHub 仓库</button>' +
        '<button class="btn" onclick="openUrl(\'https://github.com/456erddgr/rc-gaoji-toolbox/releases\')">下载旧版本</button>' +
        '<button class="btn" onclick="openUrl(\'https://github.com/456erddgr/rc-gaoji-toolbox/issues\')">问题反馈</button>' +
      '</div>' +
      '<div class="tip" style="margin-top:12px">' +
        '免责声明、更新记录、图文教程都在仓库里；连不上 GitHub 时文末有网盘备用。' +
      '</div>') +
    card('外观设置',
      '<div style="font-size:12.5px;color:var(--txt2);line-height:1.85;margin-bottom:12px">' +
        '标题栏右上角「外观」里可以调：明暗主题、液态玻璃开关、磨砂强度、玻璃厚度、' +
        '圆角大小、背景虚化与亮度、界面动画开关。' +
      '</div>' +
      '<div class="btn-row">' +
        '<button class="btn blue" onclick="if(window.RC2Settings)RC2Settings.open()">打开外观设置</button>' +
        '<button class="btn" onclick="pickWallpaper()">选一张壁纸</button>' +
        '<button class="btn ghost" onclick="clearWallpaper()">恢复默认背景</button>' +
      '</div>') +
    card('技术说明',
      '<div style="font-size:12.5px;color:var(--txt2);line-height:1.9">' +
        '· 界面：HTML/CSS/JS + Edge（Chromium）—— backdrop-filter 真玻璃，动画走 GPU<br>' +
        '· 后端：Python，直接调 adb / fastboot / scrcpy，不经过任何中间服务<br>' +
        '· su 用绝对路径 /debug_ramdisk/su（旧版本失效的根因）<br>' +
        '· 所有资源内嵌在 exe 里，装完不依赖外部环境' +
      '</div>') +
    card('免责声明',
      '<div id="dlgText" style="max-height:none;font-size:12.5px;line-height:1.9;color:var(--txt2);' +
      'white-space:pre-wrap">' + esc(DISCLAIMER) + '</div>');
  log('关于页已加载');
}

const DISCLAIMER = `【这是什么】

RC 搞机工具箱是给 DJI 遥控器用的第三方电脑工具，作者：软糖布丁。
跟大疆创新没有任何关系，不是官方软件，也没得到官方授权。

它做的事：把 adb、fastboot 这些命令包成界面，让你能备份分区、刷写镜像、投屏点按、
读写无人机参数、切换 A/B 启动槽。命令都是系统自带的，工具只是把参数拼对、把结果读回来。


【有风险，请自己想清楚】

1. 刷写分区会动到设备。镜像大小不对、刷错槽、中途断电，都可能开不了机。
   工具会做校验（大小必须等于分区、写完回读 sha256、不一致自动刷回备份），
   但它挡不住所有情况。
2. 改参数（尤其是飞行限制、地区、功率相关）可能违反当地法规，也可能让飞机失控。
   写入前工具会读回参数名核对，仍然是你自己按下的按钮。
3. 备份不是万能的。备份放在电脑上，电脑坏了、文件删了，就没了。
4. 本工具不提供固件签名、不改官方固件包、不做解 BL 之外的破解手段。


【作者不承担的责任】

因使用本工具造成的设备损坏、数据丢失、飞行事故、法规纠纷、保修失效，
作者不承担责任。你按下按钮，就默认你接受这一点。


【关于数据】

工具在本机运行，不上传任何数据，不联网校验，不统计使用情况。
唯一的联网动作是：你主动点「固件仓库 / 下载」时去第三方站点取文件，
以及点链接时打开浏览器。


【许可与致谢】

本项目以 MIT 许可开源。第三方组件：
- ViGEmBus（虚拟手柄驱动）— BSD-3-Clause，Nefarius
- 无人机参数表 — 来自 lmdegreeds/djiparam（MIT）
- DJI USB 驱动 — 原样附带，未做修改
- 固件包 — 只下载与校验 SHA256，不重签、不改包


如果这些你都能接受，再用。接受不了就关掉，没关系的。`;

/* ================= 免责声明 ================= */
async function showDisclaimer() {
  return new Promise(resolve => {
    const mask = document.createElement('div');
    mask.className = 'modal-mask';
    mask.innerHTML =
      '<div class="modal">' +
        '<div class="modal-head">' +
          '<h2>使用前必读 · 免责声明</h2>' +
          '<p>RC 搞机工具箱 v6.29 &nbsp;·&nbsp; 作者：软糖布丁</p>' +
        '</div>' +
        '<div class="modal-body">' + esc(DISCLAIMER) + '</div>' +
        '<div class="modal-foot">' +
          '<button class="btn ghost" id="disAgree">不同意并退出</button>' +
          '<button class="btn green" id="disOk">我已阅读并同意</button>' +
        '</div>' +
      '</div>';
    document.body.appendChild(mask);
    mask.querySelector('#disOk').onclick = async () => {
      await call('mark_agreed');
      mask.style.animation = 'maskIn .25s reverse';
      setTimeout(() => mask.remove(), 240);
      resolve(true);
    };
    mask.querySelector('#disAgree').onclick = async () => {
      await call('quit_app');
      resolve(false);
    };
  });
}

/* ================= 窗口按钮 ================= */
function bindWindow() {
  const bm = document.getElementById('btnMin');
  const bx = document.getElementById('btnMax');
  const bc = document.getElementById('btnClose');
  if (bm) bm.onclick = () => call('win_minimize');
  if (bx) bx.onclick = () => call('win_maximize');
  if (bc) bc.onclick = async () => {
    const okQuit = await askConfirm('退出 RC 搞机工具箱？正在跑的任务会中断。', { title: '退出', okText: '退出' });
    if (okQuit) await call('quit_app');
  };

  // 拖动窗口：标题栏空白处按住拖动（Python 侧跟随鼠标移动真实窗口）
  const tb = document.getElementById('titlebar');
  if (tb) {
    tb.addEventListener('mousedown', e => {
      if (e.button !== 0) return;
      if (e.target.closest('button, .dev-badge, a, input')) return;
      call('win_drag_start');
      e.preventDefault();
    });
    // 双击标题栏 = 最大化切换
    tb.addEventListener('dblclick', e => {
      if (e.target.closest('button, .dev-badge, a, input')) return;
      call('win_maximize');
    });
    document.addEventListener('mouseup', () => call('win_drag_end'));
  }

  // 八向拖拽缩放
  document.querySelectorAll('.rz').forEach(el => {
    el.addEventListener('mousedown', e => {
      if (e.button !== 0) return;
      call('win_resize_start', el.dataset.edge || 'se');
      e.preventDefault();
      e.stopPropagation();
    });
  });
  document.addEventListener('mouseup', () => call('win_resize_end'));
  // F11 全屏切换
  document.addEventListener('keydown', e => {
    if (e.key === 'F11') { e.preventDefault(); call('win_fullscreen'); }
  });

  const cl = document.getElementById('btnClearLog');
  if (cl) cl.onclick = () => { logBody().innerHTML = ''; };
  const cp = document.getElementById('btnCopyLog');
  if (cp) cp.onclick = () => {
    const t = logBody().innerText || '';
    navigator.clipboard.writeText(t).then(() => toast('日志已复制', 'ok'));
  };
}

/* ================= 壁纸 ================= */
async function applyWallpaper() {
  const el = document.getElementById('wallpaper');
  if (!el) return;
  const info = await call('wallpaper_info');
  if (info && info.has && info.url) {
    el.style.backgroundImage = 'url("' + info.url + '")';
    el.classList.add('on');
    document.body.classList.add('has-wp');
  } else {
    el.style.backgroundImage = '';
    el.classList.remove('on');
    document.body.classList.remove('has-wp');
  }
}

async function pickWallpaper() {
  toast('正在打开文件选择…', 'info');
  const _wp = await pickFile({ title:'选择壁纸图片', exts:'jpg,jpeg,png,webp,bmp,gif' });
  const r = _wp ? await call('pick_wallpaper', _wp) : { ok:false };
  if (r && r.ok && r.url) {
    await applyWallpaper();
    toast('壁纸已更换', 'ok');
  } else if (r && r.msg) {
    toast(r.msg, 'warn');
  }
}

async function clearWallpaper() {
  await call('clear_wallpaper');
  await applyWallpaper();
  toast('已恢复默认背景', 'ok');
}

/* ================= 状态轮询 ================= */
let statusTimer = null;
async function pollStatus() {
  const cm = await call('conn_mode');
  if (cm && cm.ok) {
    const badge = document.getElementById('devBadge');
    const txt = document.getElementById('devText');
    if (badge && txt) {
      if (cm.mode === 'fastboot') {
        badge.classList.add('on');
        badge.style.borderColor = 'rgba(255,159,10,.5)';
        txt.textContent = '⚡ Fastboot · ' + cm.serial;
        txt.style.color = 'var(--orange)';
        return;
      } else if (cm.mode === 'adb') {
        badge.style.borderColor = '';
        txt.style.color = '';
      } else {
        badge.classList.remove('on');
        txt.textContent = '未连接';
        txt.style.color = '';
        return;
      }
    }
  }
  const d = await call('quick_stat');
  const badge = document.getElementById('devBadge');
  const txt = document.getElementById('devText');
  if (!badge || !txt) return;
  if (d && d.ok && d.model && d.model !== '/') {
    badge.classList.add('on');
    txt.textContent = d.model +
      (d.temp ? ' · ' + d.temp + '℃' : '') +
      (d.avail ? ' · ' + kbHuman(d.avail) : '');
  } else {
    badge.classList.remove('on');
    txt.textContent = '未连接';
  }
}

/* ================= 启动 ================= */
async function boot() {
  try {
    if (new URLSearchParams(location.search).get('shot') === '1') {
      document.documentElement.classList.add('shot');
    }
  } catch (e) {}
  buildSidebar();
  bindWindow();
  bindBtnRipple();
  const _q = new URLSearchParams(location.search).get('page');

  const _tab = new URLSearchParams(location.search).get('tab');
  if (_q === 'dji' && _tab && ['conn', 'quick', 'full'].includes(_tab)) {
    djiTab = _tab;
  }
  go(_q && PAGES.some(p => p.id === _q) ? _q : 'overview');
  const _sc = parseInt(new URLSearchParams(location.search).get('scroll') || '0', 10);
  if (_sc) setTimeout(() => {
    const el = document.getElementById('pageWrap') || document.querySelector('.main');
    if (el) el.scrollTop = _sc; else window.scrollTo(0, _sc);
  }, 900);
  applyWallpaper();

  // ★ 状态轮询必须先起：以前它排在「等用户点同意」之后，
  //   没点同意就永远不轮询，顶栏一直停在默认文案「未连接」。
  pollStatus().catch(() => {});
  statusTimer = setInterval(() => pollStatus().catch(() => {}), 4000);

  const agreed = await call('has_agreed');
  if (!agreed || !agreed.agreed) {
    const ok = await showDisclaimer();
    if (!ok) return;
  }
  log('欢迎使用 RC 搞机工具箱 v6.29', 'hdr');
  log('作者：软糖布丁', 'dim');
}

function bindBtnRipple() {
  document.addEventListener('mousemove', e => {
    const b = e.target.closest && e.target.closest('.btn');
    if (b) {
      const r = b.getBoundingClientRect();
      b.style.setProperty('--mx', (e.clientX - r.left) + 'px');
      b.style.setProperty('--my', (e.clientY - r.top) + 'px');
    }
  });
}

let __booted = false;
function tryBoot() {
  if (__booted) return;
  // 以前这里只认 pywebview 原生通道，Edge --app 模式下 window.pywebview
  // 永远不存在 → boot() 从来没跑过，全靠 2.6 秒兜底渲染一页，
  // 于是顶栏一直「未连接」、免责声明也不弹。
  const hasWV = window.pywebview && window.pywebview.api;
  const isHttp = location.protocol === 'http:' || location.protocol === 'https:';
  if (hasWV || isHttp) {
    __booted = true;
    boot().catch(e => log('启动失败: ' + e, 'err'));
  }
}
window.addEventListener('pywebviewready', () => {
  setTimeout(tryBoot, 50);
});

// ---------------- 刷 Root（Magisk 流程） ----------------
function rootLog(html) {
  const el = document.getElementById('rootOut');
  if (el) el.innerHTML = html;
}

async function rootCheckEnv() {
  rootLog('正在检查环境…');
  const r = await call('root_env');
  if (!r || !r.ok) {
    rootLog('<span style="color:#ff6961">' + esc((r && r.msg) || '检查失败') + '</span>');
    return;
  }
  const modeTxt = r.mode === 'fastboot' ? 'Fastboot（可刷写；提取看 bootloader 是否支持 fetch）'
    : (r.mode === 'adb' ? 'ADB（系统）' : '-');
  const rows = [
    ['连接模式', modeTxt],
    ['设备', r.device || '-'],
    ['su', r.mode === 'fastboot' ? 'Fastboot 模式不需要' : (r.su || '未找到')],
    ['Magisk', r.mode === 'fastboot' ? '-' : (r.magisk_ver || '未检测到')],
    ['boot 分区', r.boot_name ? (r.boot_name + (r.boot_block ? ' → ' + r.boot_block : '')) : '-'],
    ['分区大小', r.boot_size ? (r.boot_size / 1048576).toFixed(1) + ' MB' : '-'],
    ['已有镜像', (r.backups && r.backups.length) ? r.backups.length + ' 个' : '无'],
  ];
  let h = '<div style="display:grid;grid-template-columns:100px 1fr;gap:6px 10px">';
  rows.forEach(([k, v]) => {
    h += '<div style="color:var(--txt3)">' + k + '</div><div>' + esc(v) + '</div>';
  });
  h += '</div>';
  rootLog(h);
}

async function rootExtract() {
  rootLog('正在提取 boot 镜像（约 10 秒）…');
  const r = await call('root_extract');
  if (r && r.ok) {
    const s1 = document.getElementById('rootStep1');
    if (s1) { s1.textContent = '已提取 ' + (r.size / 1048576).toFixed(1) + ' MB';
              s1.style.color = '#30d158'; }
    rootLog('<span style="color:#30d158">✓ 已提取并备份</span><br>' +
      '文件：' + esc(r.file) + '<br>大小：' + (r.size / 1048576).toFixed(1) + ' MB<br>' +
      '<div style="margin-top:10px;padding:12px;border-radius:10px;' +
      'background:rgba(10,132,255,.12);border:1px solid rgba(10,132,255,.3)">' +
      '<b>下一步：</b>' + esc(r.next) + '</div>');
    toast('boot 镜像已提取');
  } else {
    rootLog('<span style="color:#ff6961">提取失败：' +
      esc((r && r.msg) || '') + '</span>');
  }
}

async function rootPick() {
  const p = await pickFile({ title:'选择 Magisk 打好的补丁镜像（magisk_patched-*.img）', exts:'img' });
  if (!p) return;
  rootLog('正在校验补丁镜像…');
  const r = await call('root_pick_patched', p);
  const s2 = document.getElementById('rootStep2');
  if (r && r.ok) {
    if (s2) { s2.textContent = '已选择 ' + (r.size / 1048576).toFixed(1) + ' MB';
              s2.style.color = '#30d158'; }
    rootLog('<span style="color:#30d158">✓ ' + esc(r.msg) + '</span><br>' +
      '文件：' + esc(r.file));
  } else {
    if (s2) { s2.textContent = '未通过校验'; s2.style.color = '#ff6961'; }
    rootLog('<span style="color:#ff6961">' + esc((r && r.msg) || '未选择') + '</span>' +
      (r && r.block_size ? '<br>分区大小 ' + (r.block_size / 1048576).toFixed(1) +
        ' MB，你选的 ' + (r.size / 1048576).toFixed(1) + ' MB' : ''));
  }
}

async function rootFlash() {
  if (!await askConfirm('把补丁镜像刷进 boot 分区？\n\n刷完必须重启，中途别断电。')) return;
  rootLog('正在刷入…');
  const r = await call('root_flash_patched');
  if (r && r.ok) {
    rootLog('<span style="color:#30d158">✓ ' + esc(r.msg) + '</span><br>' +
      '<div style="margin-top:8px;color:var(--txt3)">备份：' + esc(r.backup || '') + '</div>' +
      '<div style="margin-top:6px;color:#ff9f0a">' + esc(r.note || '') + '</div>');
    toast('刷入完成，重启生效');
  } else {
    rootLog('<span style="color:#ff6961">刷入失败：' + esc((r && r.msg) || '') + '</span>' +
      (r && r.detail ? '<pre style="margin-top:8px;font-size:11.5px">' +
        esc(r.detail) + '</pre>' : ''));
  }
}

async function rootRestoreNow() {
  if (!await askConfirm('把最近一次备份的 boot 镜像刷回去？\n\n用于刷 Root 失败后恢复。')) return;
  rootLog('正在恢复备份…');
  const r = await call('root_restore');
  if (r && r.ok) {
    rootLog('<span style="color:#30d158">✓ ' + esc(r.msg) + '</span>');
    toast('已恢复备份');
  } else {
    rootLog('<span style="color:#ff6961">恢复失败：' + esc((r && r.msg) || '') + '</span>');
  }
}

// ---------------- 投屏（实时画面 + 控制） ----------------

async function renderMirror(wrap) {
  wrap.innerHTML = pageHead('投屏 / 截图', '实时画面 + 点击控制（真注入触摸）') +
    card('实时画面',
      '<div style="font-size:12.5px;color:var(--txt2);margin-bottom:12px">' +
      '画面约 1-2 帧/秒（DJI ROM 封了 scrcpy 的 server，只能用截图推流）。' +
      '<b>点画面可以直接操作遥控器</b>，拖动就是滑动。</div>' +
      '<div style="display:flex;gap:10px;margin-bottom:12px;flex-wrap:wrap">' +
        '<button class="btn blue" onclick="mirrorStart()">开始投屏</button>' +
        '<button class="btn" onclick="mirrorStop()">停止</button>' +
        '<button class="btn ghost" onclick="shotNow()">截一张图</button>' +
        '<button class="btn ghost" onclick="keySend(\'home\')">Home</button>' +
        '<button class="btn ghost" onclick="keySend(\'back\')">返回</button>' +
        '<button class="btn ghost" onclick="keySend(\'menu\')">菜单</button>' +
      '</div>' +
      '<div id="mirrorBox" style="position:relative;border-radius:14px;overflow:hidden;' +
      'background:rgba(0,0,0,.4);border:1px solid rgba(255,255,255,.09);' +
      'aspect-ratio:16/9;display:flex;align-items:center;justify-content:center">' +
      '<div id="mirrorHint" style="color:var(--txt3);font-size:13px">' +
      '点「开始投屏」后这里显示遥控器实时画面</div>' +
      '<img id="mirrorImg" style="display:none;width:100%;height:100%;object-fit:contain;cursor:crosshair">' +
      '</div>' +
      '<div style="margin-top:10px;font-size:12px;color:var(--txt3)" id="mirrorStat">未连接</div>');
  bindMirror();
}

function bindMirror() {
  const img = document.getElementById('mirrorImg');
  if (!img || img._bound) return;
  img._bound = true;
  let down = null;
  const toDisp = (e) => {
    const r = img.getBoundingClientRect();
    const vw = img.naturalWidth || 1920, vh = img.naturalHeight || 1080;
    // object-fit: contain 的实际显示区域
    const scale = Math.min(r.width / vw, r.height / vh);
    const dw = vw * scale, dh = vh * scale;
    const ox = (r.width - dw) / 2, oy = (r.height - dh) / 2;
    const x = (e.clientX - r.left - ox) / scale;
    const y = (e.clientY - r.top - oy) / scale;
    return [Math.max(0, Math.min(vw, x)), Math.max(0, Math.min(vh, y))];
  };
  img.addEventListener('mousedown', e => {
    down = toDisp(e);
    e.preventDefault();
  });
  img.addEventListener('mouseup', async e => {
    if (!down) return;
    const up = toDisp(e);
    const dx = Math.abs(up[0] - down[0]), dy = Math.abs(up[1] - down[1]);
    if (dx < 12 && dy < 12) {
      const r = await call('tap_xy', Math.round(down[0]), Math.round(down[1]));
      if (!r || !r.ok) toast('点击失败');
    } else {
      const r = await call('swipe_xy', Math.round(down[0]), Math.round(down[1]),
                           Math.round(up[0]), Math.round(up[1]), 320);
      if (!r || !r.ok) toast('滑动失败');
    }
    down = null;
  });
}

function mirrorStart() {
  const img = document.getElementById('mirrorImg');
  const hint = document.getElementById('mirrorHint');
  const stat = document.getElementById('mirrorStat');
  if (!img) return;
  img.src = '/stream?t=' + Date.now();
  img.style.display = 'block';
  if (hint) hint.style.display = 'none';
  mirrorOn = true;
  if (stat) stat.textContent = '已连接 · 点画面可直接操作（约 1-2 帧/秒）';
}

function mirrorStop() {
  const img = document.getElementById('mirrorImg');
  const hint = document.getElementById('mirrorHint');
  const stat = document.getElementById('mirrorStat');
  if (img) { img.src = ''; img.style.display = 'none'; }
  if (hint) hint.style.display = 'block';
  mirrorOn = false;
  if (stat) stat.textContent = '已停止';
}

async function shotNow() {
  const r = await call('screenshot');
  if (r && r.ok) toast('截图已保存：' + (r.path || ''));
  else toast('截图失败');
}

async function keySend(k) {
  const r = await call('key_press', k);
  if (!r || !r.ok) toast('按键失败：' + k);
}


/* ================= 启动引导 ================= */

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", tryBoot);
} else {
  tryBoot();
}

/* 兜底：2.6 秒后若还没渲染出侧栏，强制渲染一次 */
setTimeout(function () {
  if (!document.querySelector(".nav-item")) {
    buildSidebar();
    bindWindow();
    bindBtnRipple();
    go("overview");
  }
}, 2600);


/* ---- ADB 直刷（刷机页用） ---- */
async function initAdbFlash() {
  const capEl = document.getElementById('adbFlashCaps');
  const sel = document.getElementById('adbPart');
  if (!sel) return;
  const d = await call('partition_info');
  if (!d || !d.ok) {
    if (capEl) capEl.innerHTML = '<span style="color:var(--red)">读取失败：' + esc((d && d.err) || '未知') + '</span>';
    return;
  }
  const caps = d.caps || {};
  if (capEl) {
    if (caps.flash_adb) {
      capEl.innerHTML = '<span style="color:var(--green)">✓ 可以 ADB 直刷</span>' +
        '（机型 ' + esc(d.model || '?') + '，已识别 ' + (d.parts || []).length + ' 个分区）';
    } else {
      capEl.innerHTML = '<span style="color:var(--red)">✕ 当前不能 ADB 直刷</span>' +
        '：需要 root 权限。' + ((d.reasons || [])[0] ? esc(d.reasons[0]) : '') +
        '<br><span style="color:var(--txt3)">没有 root 时请用上面的 Fastboot 刷写（需 BL 已解锁）。</span>';
    }
  }
  const list = (d.parts || []).filter(p => p.flashable && p.name !== 'userdata');
  sel.innerHTML = list.map(p =>
    '<option value="' + p.name + '">' + p.name + (p.size_h ? '  ' + p.size_h : '') + '</option>'
  ).join('') || '<option value="">（无可用分区）</option>';
  if (!flashImg) flashImg = null;
}

async function adbFlashNow() {
  const sel = document.getElementById('adbPart');
  const part = sel && sel.value;
  if (!part) { toast('请选择目标分区', 'err'); return; }
  if (!flashImg) { toast('请先选择镜像', 'err'); return; }
  if (!await askConfirm('用 ADB 直刷写 ' + part + ' ？\n\n会先自动备份原分区，写入后回读校验；不一致会自动刷回。\n镜像：' + flashImg)) return;
  log('===== ADB 直刷 ' + part + ' =====', 'hdr');
  toast('正在刷写，请勿拔线…');
  const r = await call('flash_partition_adb', part, flashImg);
  if (r && r.ok) {
    toast('刷写完成并校验通过', 'ok');
    log(r.msg, 'ok');
  } else {
    toast('刷写失败', 'err');
    log((r && r.msg) || '未知错误', 'err');
  }
}

/* ================= 投屏 v2（scrcpy 真视频流 / 截图推流 双模式）+ 虚拟手柄 ================= */
let mv2Mode = localStorage.getItem('mv2mode') || 'auto';
let mv2CapsCache = null;

async function renderMirrorV2(wrap) {
  wrap.innerHTML =
    pageHead('投屏 / 截图', '真视频流（scrcpy）或截图推流（兼容模式），都支持点击控制') +
    card('当前设备', '<div id="mv2Caps" class="sub">正在检测…</div>' +
      '<div class="btn-row" style="margin-top:10px">' +
      '<button class="btn blue" onclick="mv2Apply()">按检测结果启动</button>' +
      '<button class="btn ghost" onclick="mv2StopAll()">全部停止</button>' +
      '<button class="btn ghost" onclick="mv2Refresh()">重新检测</button>' +
      '</div>') +
    card('投屏方式', '<div class="term-tabs">' +
      '<button class="term-tab" id="mv2tAuto" onclick="mv2SetMode(\'auto\')">自动（推荐）</button>' +
      '<button class="term-tab" id="mv2tScr" onclick="mv2SetMode(\'scrcpy\')">scrcpy 真视频流</button>' +
      '<button class="term-tab" id="mv2tStream" onclick="mv2SetMode(\'stream\')">截图推流（兼容）</button>' +
      '</div>' +
      '<div id="mv2Hint" class="tip" style="margin-top:10px"></div>' +
      '<div class="sub" style="margin-top:8px">' +
      '· scrcpy：真视频流，流畅、延迟低、可以鼠标直接点画面，需要机型不拦 app_process（RC Pro / RC Pro 2 / RC Plus / RC1）。<br>' +
      '· 截图推流：DJI RC2 唯一可用的方式，约 1~2 帧/秒，但点击/滑动是真的。' +
      '</div>') +
    card('scrcpy 窗口', '<div id="mv2ScrBox" class="sub">未启动</div>' +
      '<div class="btn-row" style="margin-top:10px">' +
      '<button class="btn blue" onclick="mv2StartScrcpy()">启动 scrcpy</button>' +
      '<button class="btn ghost" onclick="mv2StopScrcpy()">停止 scrcpy</button>' +
      '<button class="btn ghost" onclick="mv2StartScrcpy(true)">启动并录制</button>' +
      '</div>') +
    card('截图推流画面', '<div class="btn-row">' +
      '<button class="btn blue" onclick="mv2StartStream()">开始</button>' +
      '<button class="btn ghost" onclick="mv2StopStream()">停止</button>' +
      '<button class="btn ghost" onclick="mv2Shot()">截一张图</button>' +
      '<button class="btn ghost" onclick="mv2Key(\'home\')">Home</button>' +
      '<button class="btn ghost" onclick="mv2Key(\'back\')">返回</button>' +
      '</div>' +
      '<div id="mv2Box" style="margin-top:12px"><div class="empty">点「开始」后这里显示遥控器画面（约 1~2 帧/秒）</div></div>');
  mv2UpdateTabs();
  await mv2Refresh();
}

function mv2UpdateTabs() {
  ['auto', 'scrcpy', 'stream'].forEach(m => {
    const el = document.getElementById('mv2t' + m.charAt(0).toUpperCase() + m.slice(1));
    if (el) el.classList.toggle('on', mv2Mode === m);
  });
  const hint = document.getElementById('mv2Hint');
  if (hint) {
    hint.textContent = mv2Mode === 'auto'
      ? '自动：能跑 scrcpy 就用 scrcpy，跑不了就退回截图推流。'
      : (mv2Mode === 'scrcpy' ? '强制 scrcpy：RC2 上会启动失败（app_process 被拦），失败后可手动切回截图推流。'
        : '强制截图推流：任何机型都能用，但只有 1~2 帧/秒。');
  }
}

function mv2SetMode(m) {
  mv2Mode = m;
  localStorage.setItem('mv2mode', m);
  mv2UpdateTabs();
}

async function mv2Refresh() {
  const box = document.getElementById('mv2Caps');
  if (box) box.textContent = '正在检测…';
  const d = await call('mirror_status');
  mv2CapsCache = d;
  if (!box) return;
  if (!d || !d.ok) { box.textContent = '检测失败：' + ((d && d.msg) || '接口无响应'); return; }
  box.innerHTML = '机型：<b>' + esc(d.model || '未连接') + '</b>' +
    (d.profile ? '（' + esc(d.profile) + '）' : '') +
    ' · scrcpy.exe：' + (d.scrcpy_exe ? '有' : '缺失') +
    ' · app_process：' + (d.app_process === true ? '可用' : (d.app_process === false ? '被拦' : '未知')) +
    '<br>' + esc(d.tip || '');
}

async function mv2Apply() {
  const d = mv2CapsCache || await call('mirror_status');
  if (!d || !d.connected) { toast('没检测到设备'); return; }
  const useScr = mv2Mode === 'scrcpy' || (mv2Mode === 'auto' && d.suggest_scrcpy);
  if (useScr) {
    const r = await call('mirror_scrcpy_start', 1920, 60, '8M', false);
    if (r && r.ok) { toast('scrcpy 已启动（独立窗口）'); mv2PaintScr(r); return; }
    toast('scrcpy 起不来，改用截图推流');
  }
  await mv2StartStream();
}

function mv2PaintScr(r) {
  const b = document.getElementById('mv2ScrBox');
  if (b) b.innerHTML = (r && r.ok) ? ('运行中 · pid ' + (r.pid || '') + ' · ' + esc(r.msg || '')) : '未启动';
}

async function mv2StartScrcpy(record) {
  const r = await call('mirror_scrcpy_start', 1920, 60, '8M', !!record);
  mv2PaintScr(r);
  toast(r && r.ok ? 'scrcpy 已启动（独立窗口）' : ('启动失败：' + ((r && (r.err || r.msg)) || '')));
}

async function mv2StopScrcpy() {
  const r = await call('mirror_scrcpy_stop');
  mv2PaintScr(null);
  toast(r && r.ok ? '已停止 scrcpy' : '停止失败');
}

function mv2StopAll() { mv2StopScrcpy(); mv2StopStream(); }

async function mv2StartStream() {
  const box = document.getElementById('mv2Box');
  if (box) box.innerHTML = '<img id="mv2Img" style="width:100%;border-radius:12px;display:block" src="/stream?t=' + Date.now() + '">' +
    '<div class="sub" style="margin-top:8px">点画面=点击遥控器，拖动=滑动</div>';
  const img = document.getElementById('mv2Img');
  if (img) {
    img.onload = () => { if (!img.dataset.w) { img.dataset.w = img.naturalWidth; img.dataset.h = img.naturalHeight; } };
    img.onmousedown = e => { img._sx = e.offsetX; img._sy = e.offsetY; };
    img.onmouseup = e => {
      const sx = img._sx, sy = img._sy, ex = e.offsetX, ey = e.offsetY;
      const w = parseInt(img.dataset.w || img.naturalWidth || 1920);
      const h = parseInt(img.dataset.h || img.naturalHeight || 1080);
      const kx = w / img.clientWidth, ky = h / img.clientHeight;
      const x1 = sx * kx, y1 = sy * ky, x2 = ex * kx, y2 = ey * ky;
      if (Math.hypot(ex - sx, ey - sy) < 12) call('tap_xy', Math.round(x2), Math.round(y2));
      else call('swipe_xy', Math.round(x1), Math.round(y1), Math.round(x2), Math.round(y2), 180);
    };
  }
  toast('截图推流已开始');
}

function mv2StopStream() {
  const box = document.getElementById('mv2Box');
  if (box) box.innerHTML = '<div class="empty">已停止</div>';
}

async function mv2Shot() {
  const r = await call('screenshot');
  toast((r && r.ok) ? ('已保存：' + (r.path || r.file || '')) : '截图失败');
}

async function mv2Key(k) { await call('key_press', k); }

/* ---------------- 虚拟手柄 ---------------- */
let padTimer = null;

async function renderPad(wrap) {
  wrap.innerHTML =
    pageHead('虚拟手柄', '把遥控器摇杆变成电脑上的 Xbox 360 手柄（ViGEm）') +
    card('状态', '<div id="padStat" class="sub">正在检测…</div>' +
      '<div class="sub" id="padLat" style="margin-top:8px">延迟：—</div>' +
      '<div class="term-tabs" style="margin-top:10px" id="padPresets"></div>' +
      '<div class="btn-row" style="margin-top:10px">' +
      '<button class="btn blue" onclick="padStart()">开始（USB）</button>' +
      '<button class="btn" onclick="padStartNoUsb()">开始（不用 USB）</button>' +
      '<button class="btn ghost" onclick="padStop()">停止</button>' +
      '</div>') +
    padTuneCard() +
    card('实时轴值', '<div id="padAxes" class="sub">—</div>' +
      '<div class="sub" style="margin-top:8px">值域 0~2047，中点 1024。左摇杆 ← ax[3]/ax[2]，右摇杆 ← ax[0]/ax[1]。</div>') +
    card('怎么用', '<div class="sub">' +
      '1. 电脑装好 ViGEmBus 驱动（本机已装、vgamepad 已就绪）；<br>' +
      '2. 点「开始」→ 自动执行 <code>adb reverse tcp:9999 tcp:9999</code> 并监听 9999；<br>' +
      '3. 遥控器上跑发流的那一端（RC2ETX 的摇杆转发），把它指向 <code>127.0.0.1:9999</code>，每行一个 JSON：<code>{"ax":[1024,1024,1024,1024,1024,1024]}</code>；<br>' +
      '4. 电脑上会多出一个 Xbox 360 手柄，游戏里直接用。' +
      '</div>');
  await padRefresh();
  if (padTimer) clearInterval(padTimer);
  padTimer = setInterval(() => { if (curPage === 'pad') padRefresh(); }, 800);
}

async function padRefresh() {
  const d = await call('pad_state');
  const s = document.getElementById('padStat');
  if (s) {
    if (!d || !d.ok) s.textContent = '查询失败';
    else s.innerHTML = '运行中：<b>' + (d.running ? '是' : '否') + '</b>' +
      ' · 端口 ' + d.port + ' · ViGEm ' + (d.vgamepad ? '就绪' : '缺失') +
      ' · 连接 ' + esc(d.peer || '无') + ' · 速率 ' + (d.hz || 0) + ' Hz' +
      ' · 样本 ' + (d.count || 0) + (d.err ? '<br><span style="color:#ff453a">' + esc(d.err) + '</span>' : '');
  }
  const latEl = document.getElementById('padLat');
  if (latEl && d && d.ok) {
    const src = d.hz ? (1000 / d.hz) : 0;
    latEl.innerHTML = '延迟：本工具补帧 <b>' + (d.lat_ms || 0) + ' ms</b>' +
      (src ? ' · 摇杆源 ' + d.hz + ' Hz（约 ' + Math.round(src) + ' ms 一拍）' : '') +
      ' · 档位 ' + (d.preset || 'mid');
  }
  const preEl = document.getElementById('padPresets');
  if (preEl && d && d.presets && !preEl.dataset.done) {
    preEl.dataset.done = '1';
    preEl.innerHTML = d.presets.map(q =>
      '<button class="term-tab' + (q.id === d.preset ? ' on' : '') + '" data-p="' + q.id + '"' +
      ' onclick="padPreset(this.dataset.p)">' + q.id.toUpperCase() + ' · ' + q.desc + '</button>'
    ).join('');
  }
  const a = document.getElementById('padAxes');
  if (a && d && d.axes) {
    a.innerHTML = ['LV', 'LH', 'RV', 'RH', 'P1', 'P2'].map((k, i) =>
      '<div style="display:flex;align-items:center;gap:8px;margin:3px 0">' +
      '<span style="width:32px;color:#8e8e93">' + k + '</span>' +
      '<span style="width:56px;text-align:right">' + d.axes[i] + '</span>' +
      '<span style="flex:1;height:6px;background:rgba(255,255,255,.08);border-radius:3px;overflow:hidden">' +
      '<span style="display:block;height:100%;width:' + Math.round(d.axes[i] / 2047 * 100) + '%;background:#0a84ff"></span></span>' +
      '</div>').join('');
  }
}

async function padStart() {
  const r = await call('pad_start', 9999);
  toast(r && r.ok ? ('已开始（' + (r.msg || '') + '）') : ('启动失败：' + ((r && r.err) || '')));
  padRefresh();
}

async function padPreset(id) {
  const r = await call('pad_set_preset', id);
  if (r && r.ok) toast('已切到 ' + id.toUpperCase() + ' 档');
  document.querySelectorAll('#padPresets .term-tab').forEach(b => {
    b.classList.toggle('on', b.dataset.p === id);
  });
  padRefresh();
}

async function padStop() {
  const r = await call('pad_stop');
  toast(r && r.ok ? '已停止' : '停止失败');
  padRefresh();
}


async function adbdRootRefresh() {
  const st = await call('adbd_root_status');
  const box = document.getElementById('adbdRootBox');
  if (!box) return;
  if (!st || !st.ok) { box.innerHTML = '<span style="color:#ff453a">' + esc((st && st.why) || '查询失败') + '</span>'; return; }
  box.innerHTML = 'uid <b>' + esc(st.uid || '-') + '</b> · adbd-root ' +
    (st.adbd_root ? '<b style="color:#30d158">运行中</b>' : '未运行') +
    ' · service.adb.root <b>' + esc(st.adb_root_prop || '-') + '</b>' +
    ' · su ' + (st.has_su ? '有' : '<span style="color:#ff453a">无</span>') +
    ' · 载荷 ' + (st.payload ? '就绪' : '<span style="color:#ff453a">缺失</span>');
}

async function adbdRootGo(on) {
  const box = document.getElementById('adbdRootBox');
  if (box) box.textContent = on ? '正在启动 adbd-root…' : '正在恢复普通 adbd…';
  const r = on ? await call('adbd_root_enable') : await call('adbd_root_disable');
  if (r && r.ok) toast(on ? '已开启，重连后 adb 即 root' : '已恢复普通 adbd');
  else toast((r && (r.msg || r.err)) || '操作失败');
  if (on && r && r.check && box) box.innerHTML = '<pre style="white-space:pre-wrap">' + esc(r.check) + '</pre>';
  setTimeout(adbdRootRefresh, 1200);
}


/* 调参 / 固件页 */
async function renderTune(wrap) {
  wrap.innerHTML =
    pageHead('调参 / 固件', '遥控器参数读写 + 机型与固件信息') +
    '<div id="tuneBox"></div>' +
    '<div id="fwBox"></div>';
  await tuneRefresh();
  await fwRefresh();
  log('调参页已加载');
}

async function tuneRefresh() {
  const box = document.getElementById('tuneBox');
  if (!box) return;
  box.innerHTML = card('遥控器调参', '<div class="empty">读取中…</div>');
  const r = await call('rc_tune_status');
  if (!r || !r.ok) {
    box.innerHTML = card('遥控器调参',
      '<div class="tip red">' + esc((r && r.why) || '读取失败') + '</div>' +
      '<div class="btn-row"><button class="btn" onclick="tuneRefresh()">刷新</button></div>');
    return;
  }
  let rows = '';
  for (const it of r.items) {
    const v = (it.value === null || it.value === undefined) ? '-' : it.value;
    rows += '<tr><td>' + esc(it.desc) + '<div class="sub">' + esc(it.key) + '</div></td>' +
      '<td class="mono">' + esc(String(v)) + '</td>' +
      '<td>' + (it.range ? esc(it.range[0] + ' ~ ' + it.range[1]) : '-') + '</td>' +
      '<td>' + (it.has_orig ? '<span class="pill green">已记录原值</span>' : '<span class="pill">未记录</span>') + '</td>' +
      '<td><button class="btn ghost" onclick="tuneEdit(\'' + esc(it.key) + '\',' + JSON.stringify(v) + ',\'' +
        esc(it.desc || it.key) + '\',' + JSON.stringify(it.range || null) + ')">修改</button></td></tr>';
  }
  box.innerHTML = card('遥控器调参',
    '<table class="tbl"><thead><tr><th>参数</th><th>当前值</th><th>范围</th><th>原值</th><th></th></tr></thead><tbody>' +
    rows + '</tbody></table>' +
    '<div class="btn-row">' +
    '<button class="btn" onclick="tuneRefresh()">刷新</button>' +
    '<button class="btn orange" onclick="tuneRestore()">全部还原</button>' +
    '</div>' +
    '<div class="sub">所有写操作都会先把原值记到 out/rctune/orig.json，可以一键还原。</div>');
}

async function tuneEdit(key, cur, desc, rng) {
  const isNum = cur !== '-' && cur !== null && cur !== undefined && isFinite(Number(cur));
  const v = await askValue({
    title: '修改 ' + (desc || key),
    kicker: '遥控器参数',
    message: '参数键：' + key + (rng ? '\n范围：' + rng[0] + ' ~ ' + rng[1] : ''),
    label: desc || key,
    value: isNum ? cur : (cur === '-' ? '' : cur),
    min: rng ? rng[0] : null,
    max: rng ? rng[1] : null,
    integer: isNum,
    numeric: isNum,
    hint: '原值会自动记到 out/rctune/orig.json，改坏了可以点「全部还原」。'
  });
  if (v === null) return;
  const r = await call('rc_tune_set', key, v);
  if (r && r.ok) toast('已修改：' + key + ' = ' + r.after);
  else toast((r && (r.why || r.out)) || '修改失败');
  setTimeout(tuneRefresh, 600);
}

async function tuneRestore() {
  const r = await call('rc_tune_restore');
  if (r && r.ok) toast('已还原全部参数');
  else toast((r && r.why) || '还原失败');
  setTimeout(tuneRefresh, 600);
}

async function fwRefresh() {
  const box = document.getElementById('fwBox');
  if (!box) return;
  const r = await call('fw_info');
  if (!r || !r.ok) {
    box.innerHTML = card('机型与固件',
      '<div class="tip red">' + esc((r && r.why) || '读取失败') + '</div>');
    return;
  }
  const kv = (k, v) => '<tr><td>' + esc(k) + '</td><td class="mono">' + esc(v || '-') + '</td></tr>';
  box.innerHTML = card('机型与固件',
    '<table class="tbl"><tbody>' +
    kv('机型', r.model) + kv('设备代号', r.device) + kv('平台', r.platform) +
    kv('Android', r.android) + kv('固件版本', r.firmware) +
    kv('安全补丁', r.security_patch) + kv('槽位', r.slot) +
    kv('校验状态', r.verifiedboot) + kv('BL 锁', r.flash_locked) +
    '</tbody></table>' +
    '<div class="btn-row">' +
    '<button class="btn blue" onclick="openDji()">打开官方固件下载页</button>' +
    '<button class="btn" onclick="fwPick()">校验本地固件包</button>' +
    '<button class="btn ghost" onclick="fwRefresh()">刷新</button>' +
    '</div>' +
    '<div id="fwLocal" class="sub"></div>' +
    '<div class="tip">' + esc(r.note) + '</div>');
}

async function openDji() {
  const r = await call('fw_info');
  const u = (r && r.official_page) || 'https://www.dji.com/cn/downloads';
  await call('open_url', u);
  toast('已用浏览器打开官方页面');
}

async function fwPick() {
  const el = document.getElementById('fwLocal');
  if (el) el.textContent = '校验中…';
  const _fp = await pickFile({ title:'选择固件包', exts:'zip,bin,img' });
  const r = _fp ? await call('pick_firmware', _fp) : { ok:false };
  if (!r || !r.ok) {
    if (el) el.textContent = (r && r.why) || '校验失败';
    return;
  }
  if (el) el.textContent = '类型：' + r.kind + ' · 大小：' + kbHuman(r.size / 1024) + ' · sha256：' + r.sha256.slice(0, 32) + '…';
}



function padTuneCard() {
  const sl = (id, label, min, max, step, val, hint) =>
    '<div style="margin:10px 0">' +
    '<div class="sub" style="display:flex;justify-content:space-between">' +
    '<span>' + label + '</span><b id="' + id + 'Val">' + val + '</b></div>' +
    '<input class="slider" type="range" id="' + id + '" min="' + min + '" max="' + max +
    '" step="' + step + '" value="' + val + '" oninput="padTuneSync()" style="width:100%">' +
    '<div class="sub">' + hint + '</div></div>';
  return card('穿越机（FPV）调参',
    sl('tuneDz', '死区', 0, 0.2, 0.005, 0.02, '摇杆离中点不到这个比例就当作回中，0.02~0.05 适合多数摇杆') +
    sl('tuneEx', '曲线 EXP', -1, 1, 0.05, 0, '越大中点越软、两端越陡；0 是线性，0.3~0.5 接近飞手手感') +
    sl('tuneThr', '油门限位', 0.3, 1, 0.05, 1, '右摇杆纵向最大行程，限到 0.6 就是 60% 油门') +
    '<div class="btn-row">' +
    '<button class="btn blue" onclick="padTuneApply()">应用调参</button>' +
    '<button class="btn orange" onclick="padSelfTest()">一键自检</button>' +
    '</div><div id="padTuneOut" class="sub" style="margin-top:8px"></div>');
}

function padTuneSync() {
  const d = document.getElementById('tuneDz'), e = document.getElementById('tuneEx'), t = document.getElementById('tuneThr');
  if (d) document.getElementById('tuneDzVal').textContent = Number(d.value).toFixed(3);
  if (e) document.getElementById('tuneExVal').textContent = Number(e.value).toFixed(2);
  if (t) document.getElementById('tuneThrVal').textContent = Number(t.value).toFixed(2);
}

async function padTuneApply() {
  const dz = Number(document.getElementById('tuneDz').value);
  const ex = Number(document.getElementById('tuneEx').value);
  const thr = Number(document.getElementById('tuneThr').value);
  const r = await call('pad_set_tuning', dz, ex, thr);
  const out = document.getElementById('padTuneOut');
  if (out) out.textContent = r && r.ok
    ? '已生效：死区 ' + r.tuning.dz.toFixed(3) + ' · 曲线 ' + r.tuning.ex.toFixed(2) + ' · 油门限位 ' + r.tuning.thr.toFixed(2)
    : '应用失败：' + ((r && r.why) || '未知');
}

async function padSelfTest() {
  const out = document.getElementById('padTuneOut');
  if (out) out.textContent = '自检中…';
  const r = await call('pad_selftest');
  if (!out) return;
  if (!r || !r.ok) { out.textContent = '自检失败'; return; }
  out.innerHTML = r.items.map(i =>
    '<div>' + (i.ok ? '✅' : '⚠️') + ' ' + esc(i.item) + '：' + esc(i.detail) + '</div>').join('') +
    '<div style="margin-top:6px">' + (r.pass ? '<b style="color:#30d158">全部通过</b>' : '<b style="color:#ff9f0a">有项目未通过，见上面</b>') + '</div>';
}



/* ============ 固件仓库 ============ */
let fwBrand = 'DJI', fwModel = '', fwVer = '', fwCat = '', fwTimer = null;
let fwOnlyRc = false;   // false = 机型列表里既列飞机也列遥控器

async function renderFw(wrap) {
  wrap.innerHTML =
    pageHead('固件仓库', '全机型原始固件 · 一键预览与下载（第三方归档源，非大疆官方）') +
    card('选择机型',
      '<div style="display:flex;gap:10px;flex-wrap:wrap;align-items:center">' +
      '<select class="sel" id="fwBrand" onchange="fwLoadModels()"><option value="DJI">大疆 DJI</option><option value="Autel">道通 Autel</option></select>' +
      '<button class="btn ghost" id="fwRcBtn" onclick="fwToggleRc()">只看遥控器</button>' +
      '<select class="sel" id="fwModel" onchange="fwLoadVersions()" style="min-width:320px"><option>读取中…</option></select>' +
      '<select class="sel" id="fwVer" onchange="fwLoadCats()" style="min-width:150px"><option>版本</option></select>' +
      '<select class="sel" id="fwCat" onchange="fwPreview()" style="min-width:130px"><option>类别</option></select>' +
      '<button class="btn" onclick="fwLoadModels(true)">刷新目录</button>' +
      '</div><div class="sub" style="margin-top:8px">遥控器机型排在前面；目录缓存 12 小时，点「刷新目录」强制重取。</div>') +
    '<div id="fwPrev"></div>' +
    '<div id="fwDl"></div>';
  const st = await call('fwrepo_state');
  await fwLoadModels();
}

async function fwLoadModels(force) {
  fwBrand = (document.getElementById('fwBrand') || {}).value || 'DJI';
  const sel = document.getElementById('fwModel');
  if (sel) sel.innerHTML = '<option>读取中…</option>';
  const r = await call('fwrepo_models', fwBrand, fwOnlyRc);
  if (!r || !r.ok) { if (sel) sel.innerHTML = '<option>失败：' + esc((r && (r.why || r.msg)) || '') + '</option>'; return; }
  const items = r.items || [];
  if (sel) sel.innerHTML = items.map(i =>
    '<option value="' + esc(i.code) + '">' + esc(i.cn) + '（' + i.versions + ' 个版本）</option>').join('');
  fwModel = items.length ? items[0].code : '';
  await fwLoadVersions();
}

async function fwLoadVersions() {
  fwModel = (document.getElementById('fwModel') || {}).value || '';
  const sel = document.getElementById('fwVer');
  if (!fwModel) return;
  if (sel) sel.innerHTML = '<option>读取中…</option>';
  const r = await call('fwrepo_versions', fwModel, fwBrand);
  const items = (r && r.items) || [];
  if (sel) sel.innerHTML = items.map(v => '<option value="' + esc(v) + '">' + esc(v) + '</option>').join('');
  fwVer = items.length ? items[0] : '';
  await fwLoadCats();
}

async function fwLoadCats() {
  fwVer = (document.getElementById('fwVer') || {}).value || '';
  const sel = document.getElementById('fwCat');
  if (!fwVer) return;
  const r = await call('fwrepo_cats', fwModel, fwVer, fwBrand);
  const items = (r && r.items) || [];
  if (sel) sel.innerHTML = items.map(c => '<option value="' + esc(c) + '">' + esc(c) + '</option>').join('');
  fwCat = items.length ? items[0] : '';
  await fwPreview();
}

async function fwPreview() {
  fwCat = (document.getElementById('fwCat') || {}).value || '';
  const box = document.getElementById('fwPrev');
  if (!box) return;
  box.innerHTML = card('固件信息', '<div class="sub">读取中…</div>');
  const r = await call('fwrepo_preview', fwModel, fwVer, fwCat, fwBrand);
  if (!r || !r.ok) {
    box.innerHTML = card('固件信息', '<div class="tip red">' + esc((r && (r.why || r.msg)) || '预览失败') + '</div>');
    return;
  }
  const kv = (k, v) => '<tr><td>' + esc(k) + '</td><td class="mono">' + esc(v || '-') + '</td></tr>';
  box.innerHTML = card('固件信息',
    '<table class="tbl"><tbody>' +
    kv('机型', r.cn + '（' + r.code + '）') + kv('版本', r.ver) + kv('类别', r.category) +
    kv('Anti-Rollback', r.anti_rollback || '未知') +
    kv('SHA256', r.sha256) +
    '</tbody></table>' +
    (r.notes ? '<div class="sub" style="margin-top:8px">更新说明：' + esc(r.notes) + '</div>' : '') +
    '<div class="btn-row">' +
    '<button class="btn blue" onclick="fwDownload()">下载这个版本</button>' +
    '<button class="btn ghost" onclick="fwOpenDir()">打开下载目录</button>' +
    '<button class="btn orange" onclick="fwPush()">推送到遥控器</button>' +
    '</div>' +
    '<div class="tip">第三方归档源，不是大疆官方发布；能否被你的机型接受取决于机型的安全校验（Anti-Rollback / 签名）。本工具只负责把文件下好并校验 SHA256。</div>');
  fwStartPoll();
}

async function fwDownload() {
  const r = await call('fwrepo_download', fwModel, fwVer, fwCat, fwBrand);
  const box = document.getElementById('fwDl');
  if (box) box.innerHTML = card('下载', '<div class="sub">' +
    (r && r.ok ? '已开始，保存到：' + esc(r.dest) : '失败：' + esc((r && (r.why || r.msg)) || '')) + '</div>');
  fwStartPoll();
}

function fwStartPoll() {
  if (fwTimer) return;
  fwTimer = setInterval(fwPoll, 700);
  fwPoll();
}

async function fwPoll() {
  if (curPage !== 'fw') { clearInterval(fwTimer); fwTimer = null; return; }
  const r = await call('fwrepo_state');
  const box = document.getElementById('fwDl');
  if (!box || !r) return;
  if (!r.running && !r.done) return;
  const pct = r.total ? Math.min(100, (r.done * 100 / r.total)) : 0;
  const mb = (r.done / 1048576).toFixed(1), tm = (r.total / 1048576).toFixed(0);
  box.innerHTML = card('下载',
    '<div class="sub">' + esc(r.code) + ' ' + esc(r.ver) +
    ' · ' + (r.running ? '下载中' : (r.err ? '已停止' : '完成')) +
    ' · ' + mb + ' MB' + (r.total ? ' / ' + tm + ' MB' : '') +
    (r.speed ? ' · ' + r.speed + ' MB/s' : '') + '</div>' +
    '<div style="height:10px;border-radius:6px;background:rgba(255,255,255,.08);margin:10px 0;overflow:hidden">' +
    '<div style="height:100%;width:' + pct + '%;background:linear-gradient(90deg,#0a84ff,#30d158)"></div></div>' +
    (r.path ? '<div class="sub mono">' + esc(r.path) + '</div>' : '') +
    (r.err ? '<div class="tip red">' + esc(r.err) + '</div>' : '') +
    '<div class="btn-row">' +
    (r.running ? '<button class="btn orange" onclick="fwCancel()">取消下载</button>' : '') +
    '<button class="btn ghost" onclick="fwOpenDir()">打开下载目录</button>' +
    '</div>');
  if (!r.running) { clearInterval(fwTimer); fwTimer = null; }
}

async function fwCancel() {
  await call('fwrepo_cancel');
  setTimeout(fwPoll, 400);
}

async function fwOpenDir() {
  await call('fwrepo_open_dir', fwModel || '');
}



async function fwPush() {
  const d = await call('fwrepo_state');
  const path = (d && d.path) || '';
  if (!path) { toast('先下载一个固件，再推送'); return; }
  if (!await askConfirm('把 ' + path.split('\\').pop() + ' 推送到遥控器内部存储？\n（推完还要在遥控器里走本地升级，DJI 固件必须由机型自己校验签名）')) return;
  toast('正在推送，大文件会慢…');
  const r = await call('fwrepo_push', path, fwModel || '');
  toast(r && r.ok ? '已推送：' + r.remote + '（' + (r.size / 1048576).toFixed(0) + ' MB）'
                  : ((r && (r.msg || r.why)) || '推送失败'));
}



/* ============ 无人机调参（纯电脑：USB 直连飞机） ============ */
let djiTab = 'conn';
const DJI_TABS = [
  { id: 'conn',  name: '① 连接飞机',        ico: '🔌' },
  { id: 'quick', name: '② 简易调参（开关）', ico: '🎚' },
  { id: 'full',  name: '③ 全部参数（专业）', ico: '🎛' },
];

async function renderDji(wrap) {
  wrap.innerHTML =
    pageHead('无人机调参',
      '纯电脑直连飞机：USB 线把飞机插到电脑上就能读写飞控参数——不需要遥控器，也不需要在遥控器上装任何 App') +
    '<div class="btn-row" id="djiTabs" style="margin-bottom:14px">' +
      DJI_TABS.map((t, i) => '<button id="djiTab' + i + '" class="btn ' +
        (t.id === djiTab ? 'blue' : 'ghost') + '" onclick="djiGoTab(\'' + t.id + '\')">' +
        t.ico + ' ' + esc(t.name) + '</button>').join('') +
    '</div>' +
    '<div id="djiBody"></div>';
  await djiGoTab(djiTab);
}

async function djiGoTab(tab) {
  djiTab = tab;
  DJI_TABS.forEach((t, i) => {
    const b = document.getElementById('djiTab' + i);
    if (b) b.className = 'btn ' + (t.id === tab ? 'blue' : 'ghost');
  });
  const body = document.getElementById('djiBody');
  if (!body) return;
  body.innerHTML = '';
  if (tab === 'conn') await renderDjiConn(body);
  else if (tab === 'quick') await renderQuick(body);
  else await renderFc(body);
}

async function renderDjiConn(body) {
  body.innerHTML =
    card('① 连接飞机（USB 直连，纯电脑）', '<div id="fcStat" class="sub">正在检测…</div>' +
      '<div class="btn-row" style="margin-top:10px">' +
      '<button class="btn blue" onclick="fcAutoConnect()">一键连接（USB 直连飞机优先）</button>' +
      '<button class="btn" onclick="fcPortsScan()">扫描串口</button>' +
      '<button class="btn ghost" onclick="fcDisconnect()">断开</button>' +
      '<button class="btn ghost" onclick="fcStatus()">刷新</button>' +
      '</div>' +
      '<div class="tip info" style="margin-top:12px">怎么接：<br>' +
      '1. 飞机正常开机，用数据线把 <b>飞机</b> 直接插到电脑（不要插遥控器）；<br>' +
      '2. DJI 的 USB 驱动（本工具安装包已内置，装完即生效）；<br>' +
      '3. 点「一键连接」——程序自动找 VID 2CA3 的 DJI 串口并握手（读表属性 0xE0）；<br>' +
      '4. 握手成功后去「② 简易调参」点开关，或去「③ 全部参数」逐条读写。</div>') +
    fcUsbCard() +
    card('备用路径：在遥控器本体上跑 DjiParam（不需要电脑）', '<div id="djiStat" class="sub">正在检测…</div>' +
      '<div class="btn-row" style="margin-top:10px">' +
      '<button class="btn" onclick="djiInstall()">一键安装到遥控器</button>' +
      '<button class="btn" onclick="djiLaunch()">在遥控器上打开</button>' +
      '<button class="btn ghost" onclick="djiStop()">关闭</button>' +
      '<button class="btn ghost" onclick="djiRefresh()">刷新</button>' +
      '</div>' +
      '<div class="sub" style="margin-top:8px">这是备用方案：把调参 App 装进遥控器自己跑。'
      + '主路径还是上面的「纯电脑 USB 直连」——不用遥控器。</div>') +
    card('支持的机型与参数条数', '<div id="djiModels" class="sub">读取中…</div>' +
      '<div class="sub" style="margin-top:8px">参数表来自 App 自带 assets；机型对不上时 App 会走通用表（952 条）。</div>') +
    card('怎么用 / 风险', '<div class="sub">' +
      '· 读写飞控参数有风险：可能触发限飞、自检失败或影响保修。<br>' +
      '· 参数表与协议移植自开源项目 lmdegreeds/djiparam（MIT），不是大疆官方工具。<br>' +
      '· 所有写入都带三重保护：写前核对飞机回报的参数名（不一致直接拒写）、原值自动备份、写完回读。<br>' +
      '<span style="color:#ff9f0a">⚠️ 请在不起飞、桨叶拆掉的情况下先熟悉。</span>' +
      '</div>');
  await fcStatus();
  await djiRefresh();
}

async function djiRefresh() {
  const el = document.getElementById('djiStat');
  const d = await call('dji_param_status');
  if (el) {
    if (!d || !d.ok) el.innerHTML = '<span style="color:#ff453a">' + esc((d && d.why) || '查询失败') + '</span>';
    else {
      el.innerHTML =
        '连接：<b>' + (d.connected ? '已连上遥控器' : '未连接') + '</b>' +
        ' · 已安装：<b>' + (d.installed ? '是（v' + esc(d.ver || '?') + '）' : '否') + '</b>' +
        ' · 内置包：' + esc(d.apk || '缺失') + (d.apk_size ? '（' + (d.apk_size / 1024).toFixed(0) + ' KB）' : '') +
        (d.why ? '<br><span style="color:#ff9f0a">' + esc(d.why) + '</span>' : '');
    }
  }
  const inf = await call('dji_param_info');
  const mEl = document.getElementById('djiModels');
  if (mEl && inf && inf.ok && inf.models) {
    const keys = Object.keys(inf.models).filter(k => k !== '_err');
    const order = ['通用'].concat(keys.filter(k => k !== '通用').sort());
    mEl.innerHTML = order.map(k =>
      '<span class="pill" style="margin:2px 6px 2px 0">' + esc(k === '通用' ? '通用' : k) +
      ' · ' + inf.models[k] + '</span>').join('') +
      '<div style="margin-top:8px">SHA256：<span class="mono">' + esc((inf.sha256 || '').slice(0, 32)) + '…</span></div>';
  } else if (mEl) {
    mEl.textContent = (inf && inf.why) || '读取失败';
  }
}

async function djiInstall() {
  toast('正在装到遥控器…');
  const r = await call('dji_param_install');
  toast((r && (r.msg || r.why)) || '失败');
  await djiRefresh();
}

async function djiLaunch() {
  const r = await call('dji_param_launch');
  toast((r && (r.msg || r.why)) || '失败');
}

async function djiStop() {
  const r = await call('dji_param_stop');
  toast((r && (r.msg || r.why)) || '失败');
}



/* ============ 电脑端飞控调参（PC 直连遥控器 DUML 回环口） ============ */
let fcCat = '';

async function renderFc(wrap) {
  wrap.innerHTML =
    pageHead('全部飞控参数（专业）', '逐条搜索、读取、写入飞控参数——同样是 USB 直连飞机，纯电脑，不依赖遥控器') +
    card('连接', '<div id="fcStat" class="sub">正在检测…</div>' +
      '<div class="btn-row" style="margin-top:10px">' +
      '<button class="btn blue" onclick="fcAutoConnect()">一键连接（USB 直连飞机优先）</button>' +
      '<button class="btn ghost" onclick="fcDisconnect()">断开</button>' +
      '<button class="btn" onclick="fcRestore()">还原改过的参数</button>' +
      '<button class="btn ghost" onclick="fcStatus()">刷新</button>' +
      '</div>') +
    fcUsbCard() +
    card('筛选', '<div class="btn-row"><input id="fcKw" class="inp" placeholder="按名字搜索，例如 gps / imu / rth" style="min-width:320px">' +
      '<select id="fcCatSel" class="sel" onchange="fcSetCat(this.value)" style="min-width:260px"></select>' +
      '<button class="btn" onclick="fcLoad()">查询</button>' +
      '<button class="btn ghost" onclick="fcReadVisible()">读取当前列表</button></div>' +
      '<div class="sub" style="margin-top:8px" id="fcMeta"></div>') +
    card('参数', '<div id="fcList" class="sub">还没有查询。先「连接」，再点「查询」。</div>') +
    card('怎么用 / 风险', '<div class="sub">' +
      '1. 遥控器 USB 连电脑、允许调试，遥控器正常开机并连上无人机（对频完成）；<br>' +
      '2. 点「连接」：执行 <code>adb forward tcp:40007/40008</code> 并读一次表属性（0xE0）确认链路；<br>' +
      '3. 搜索/选分类 →「查询」列出参数，点某行的「读」看当前值，点「改」写入新值；<br>' +
      '4. 写入前程序会先向飞控核对这个索引上的参数名字，名字对不上就拒绝写（防串参）；' +
      '每次写入都会把原值记到 <span class="mono">out/fcparam/orig.json</span>，可一键还原。<br>' +
      '<span style="color:#ff9f0a">⚠️ 读写飞控参数有风险：可能触发限飞、自检失败或影响保修。协议移植自开源项目 lmdegreeds/djiparam（MIT）。改之前先记原值。</span>' +
      '</div>');
  await fcStatus();
}

async function fcStatus() {
  const el = document.getElementById('fcStat');
  const d = await call('fc_status');
  if (!el) return;
  if (!d || !d.ok) { el.innerHTML = '<span style="color:#ff453a">' + esc((d && d.why) || '查询失败') + '</span>'; return; }
  el.innerHTML =
    '飞机链路：<b>' + (d.link === 'usb' ? 'USB 直连（纯电脑）' :
        (d.link === 'rc' ? '经遥控器' : '未连接')) + '</b>' +
    (d.port ? ' · 串口 ' + esc(d.port) : '') +
    ' · 遥控器：<b>' + (d.rc_connected ? '已连上' : '未连（不影响 USB 直连）') + '</b>' +
    (d.replies !== undefined ? ' · 已收包 ' + d.replies : '') +
    '<br>参数表：<b>' + ((d.table && d.table.count) || 0) + ' 条</b>' +
    ((d.table && d.table.version) ? '（' + esc(d.table.version) + '）' : '') +
    (d.err ? '<br><span style="color:#ff9f0a">' + esc(d.err) + '</span>' : '');
  const cs = await call('fc_categories');
  const sel = document.getElementById('fcCatSel');
  if (sel && cs && cs.ok) {
    sel.innerHTML = '<option value="">全部类别（' + cs.total + ' 条）</option>' +
      cs.items.map(i => '<option value="' + esc(i.cat) + '"' + (i.cat === fcCat ? ' selected' : '') + '>' +
        esc(i.cn || i.cat) + '（' + i.n + '）</option>').join('');
  }
  const meta = document.getElementById('fcMeta');
  if (meta && cs && cs.ok && cs.meta) meta.textContent = '参数表来源：' + cs.meta.src + ' · 版本 ' + (cs.meta.version || '?');
}

function fcSetCat(v) { fcCat = v; fcLoad(); }
function fcSetVal(t, i, ty, val, nm) {
  document.getElementById('fcv_' + t + '_' + i).textContent = val === null ? '读不到' : val;
}
async function fcReadOne(t, i, ty, nm) {
  document.getElementById('fcv_' + t + '_' + i).textContent = '读取中…';
  const r = await call('fc_read', t, i, ty);
  fcSetVal(t, i, ty, r && r.ok ? r.value : null, nm);
  if (!r || !r.ok) toast('读取失败：' + ((r && r.why) || '未知'));
}
async function fcWriteOne(t, i, ty, nm, mn, mx) {
  const cell = document.getElementById('fcv_' + t + '_' + i);
  const cur = cell ? cell.textContent : '—';
  const isFloat = /F32|F64|DOUBLE|FLOAT/i.test(String(ty));
  const curNum = (cur === '—' || cur === '读不到' || cur === '读取中…') ? '' : cur;
  const v = await askValue({
    title: '写入「' + nm + '」',
    kicker: '飞控参数 · 索引 ' + i + ' · ' + ty,
    message: '参数表里声明范围 ' + mn + ' ~ ' + mx + '，当前显示值 ' + cur + '。'
      + '\n写入前会再读一次板子上的名字核对，名字不一致就直接拒绝。',
    label: nm,
    value: curNum,
    min: isFinite(Number(mn)) ? Number(mn) : null,
    max: isFinite(Number(mx)) ? Number(mx) : null,
    step: isFloat ? 0.1 : 1,
    integer: !isFloat,
    hint: '改完会回读一次，只显示板子上真实生效的值。'
  });
  if (v === null) return;
  const num = Number(v);
  if (!isFinite(num)) { toast('请输入数字'); return; }
  const r = await call('fc_write', t, i, ty, num, nm);
  toast((r && (r.msg || r.why)) || '失败');
  if (r && r.ok) fcSetVal(t, i, ty, r.readback, nm);
}
async function fcLoad() {
  const kw = (document.getElementById('fcKw') || {}).value || '';
  const r = await call('fc_search', kw, fcCat, 400);
  const box = document.getElementById('fcList');
  if (!box) return;
  if (!r || !r.ok) { box.textContent = (r && r.why) || '查询失败'; return; }
  if (!r.items.length) { box.textContent = '没有匹配的参数'; return; }
  box.innerHTML = '<table class="tbl"><tr><th>参数</th><th>索引</th><th>类型</th><th>范围</th><th>当前值</th><th></th></tr>' +
    r.items.map(p =>
      '<tr><td>' + esc(p.name) + (p.fav ? ' ★' : '') + '<div class="sub">' + esc(p.cat_cn || p.cat || '') + '</div></td>' +
      '<td class="mono">' + p.index + '</td><td class="mono">' + esc(p.type) + '</td>' +
      '<td class="sub">' + p.min + ' ~ ' + p.max + '</td>' +
      '<td class="mono" id="fcv_' + p.table + '_' + p.index + '">—</td>' +
      '<td><button class="btn ghost" onclick="fcReadOne(' + p.table + ',' + p.index + ',\'' + p.type + '\',\'' + esc(p.name) + '\')">读</button> ' +
      '<button class="btn" onclick="fcWriteOne(' + p.table + ',' + p.index + ',\'' + p.type + '\',\'' + esc(p.name) + '\',' + p.min + ',' + p.max + ')">改</button></td></tr>'
    ).join('') + '</table>';
  const meta = document.getElementById('fcMeta');
  if (meta) meta.textContent = '本次列出 ' + r.total + ' 条' + (r.truncated ? '（已截断，建议加关键字）' : '');
}
async function fcProbe() {
  toast('正在连接…');
  const r = await call('fc_probe');
  toast((r && (r.msg || r.why)) || (r && r.ok ? '已连接' : '失败'));
  await fcStatus();
}
async function fcDisconnect() {
  await call('fc_disconnect');
  toast('已断开');
  await fcStatus();
}
async function fcRestore() {
  const r = await call('fc_restore');
  toast((r && (r.msg || r.why)) || '失败');
}
async function fcReadVisible() {
  const rows = Array.from(document.querySelectorAll('#fcList table tr')).slice(1);
  if (!rows.length) { toast('先查询出参数'); return; }
  const items = [];
  for (const tr of rows.slice(0, 40)) {
    const td = tr.querySelectorAll('td');
    const id = td[4].id;               // fcv_<table>_<index>
    const m = id.match(/^fcv_(\d+)_(\d+)$/);
    if (!m) continue;
    items.push({ table: Number(m[1]), index: Number(m[2]), type: td[2].textContent.trim(), name: td[0].textContent.trim() });
  }
  toast('读取 ' + items.length + ' 项…');
  const r = await call('fc_read_batch', items, 40);
  if (r && r.ok) {
    r.items.forEach(it => fcSetVal(it.table, it.index, it.type, it.value, it.name));
    toast('已读取 ' + r.items.filter(x => x.ok).length + '/' + r.items.length);
  } else toast((r && r.why) || '失败');
}



function fcUsbCard() {
  return card('直连飞机（USB，不经过遥控器）',
    '<div class="sub">把飞机用 USB 线直接插到电脑上，点「扫描串口」→「直连」。' +
    '飞机插上后一般会出现一个 DJI 串口（VID 2CA3）。注意：DJI Assistant 2 会独占串口，先关掉它。</div>' +
    '<div class="sub" id="fcPorts" style="margin-top:8px">还没扫描。</div>' +
    '<div class="btn-row" style="margin-top:10px">' +
    '<button class="btn blue" onclick="fcPortsScan()">扫描串口</button>' +
    '<button class="btn" onclick="fcConnectUsb()">直连飞机</button>' +
    '<button class="btn ghost" onclick="fcReconnectRc()">备用：改回经遥控器</button>' +
    '</div>');
}

async function fcPortsScan() {
  const el = document.getElementById('fcPorts');
  if (el) el.textContent = '扫描中…';
  const r = await call('fc_ports');
  if (!el) return;
  if (!r || !r.ok) { el.innerHTML = '<span style="color:#ff453a">' + esc((r && r.why) || '失败') + '</span>'; return; }
  if (!r.items.length) { el.textContent = '没有检测到任何串口（飞机没插或驱动没装）。'; return; }
  el.innerHTML = r.items.map(p =>
    '<div>' + (p.dji ? '🎯 ' : '• ') + '<b>' + esc(p.port) + '</b> ' + esc(p.name || '') +
    (p.dji ? ' <span style="color:#30d158">（DJI 设备）</span>' : '') + '</div>').join('');
}

async function fcConnectUsb() {
  toast('正在直连飞机…');
  const r = await call('fc_connect_usb', null, 115200);
  toast((r && (r.msg || r.why)) || '失败');
  await fcStatus();
}

async function fcReconnectRc() {
  await call('fc_connect_rc');
  toast('已改回「经遥控器」模式');
  await fcStatus();
}



function fwToggleRc() {
  fwOnlyRc = !fwOnlyRc;
  const b = document.getElementById('fwRcBtn');
  if (b) b.textContent = fwOnlyRc ? '现在：只看遥控器（点一下看全部）' : '只看遥控器';
  fwLoadModels();
}



/* ============ 简易调参：一点就开 / 一关就关 / 一拉就变 ============ */
let qkData = { switches: [], sliders: [] };
let qkVals = {};

async function renderQuick(wrap) {
  wrap.innerHTML =
    pageHead('简易调参', '开关式飞控参数：点一下就开，点一下就关，滑块一拉就变——改完看得见、能还原、能回出厂') +
    card('连接', '<div id="qkStat" class="sub">正在检测…</div>' +
      '<div id="qkPreflight" class="sub" style="margin-top:8px"></div>' +
      '<div class="btn-row" style="margin-top:10px">' +
      '<button class="btn blue" onclick="qkConnect()">连接（自动：飞机 USB 优先）</button>' +
      '<button class="btn ghost" onclick="qkRead()">读取当前值</button>' +
      '<button class="btn ghost" onclick="qkRevert()">撤销我改的（还原备份）</button>' +
      '<button class="btn red" onclick="qkFactory()">恢复出厂参数</button>' +
      '<button class="btn ghost" onclick="qkLoad()">刷新列表</button>' +
      '</div>') +
    card('本机型不适用的项（如实列出，不给你假开关）', '<div id="qkDropped" class="sub">正在载入…</div>') +
    card('地区与法规（FCC / CE）', '<div id="qkRegions" class="sub">正在载入…</div>') +
    card('开关（一点就开 / 一关就关）', '<div id="qkSwitches" class="sub">正在载入…</div>') +
    card('滑块（数值类，一拉就变）', '<div id="qkSliders" class="sub">正在载入…</div>') +
    card('说明与风险', '<div class="sub">' +
      '· 每个开关都写了**中文名**，下面小字是**参数原名**与出处——两行对着看，改之前你能自己核对。<br>' +
      '· 开关只列三种：① 用户点名要的（FCC 地区、解除限高/限速、限飞）② 有公开依据的（djiparam 的 known_toggles，MIT）③ 参数表里 min=0 / max=1 的真布尔量。<br>' +
      '· 写入三重保护：写前核对飞机回报的参数名（不一致直接拒写）、原值自动备份、写完回读。<br>' +
      '· 「撤销我改的」＝按备份还原（只还原你改过的）；「恢复出厂参数」＝把带默认值的项写回参数表默认值。<br>' +
      '· 没连上时按钮会告诉你原因，不会假装成功。<br>' +
      '· ⚠️ 飞控参数会影响飞行行为，请在不起飞、桨叶拆掉的情况下先熟悉。FCC / 解除限高限速属于地区与法规项，请自行确认当地法律。' +
      '</div>');

  await qkLoad();
  await qkLoadRegions();
}

async function qkLoadRegions() {
  const el = document.getElementById('qkRegions');
  if (!el) return;
  const r = await call('fc_regions');
  const rows = (r && r.regions) || [];
  let html = '<table class="tbl"><tr><th>地区</th><th>写入值</th><th>操作</th></tr>';
  rows.forEach(g => {
    html += '<tr><td><b>' + esc(g.cn) + '</b>' +
      (g.iso ? '<div class="sub mono">ISO ' + esc(g.iso) + '</div>' : '') + '</td>' +
      '<td class="mono">' + esc(g.value) + '</td>' +
      '<td><button class="btn ghost" onclick="qkSet(\'ce_country_type\',' + Number(g.value) + ')">切到这个地区</button></td></tr>';
  });
  html += '</table>';
  html += '<div class="sub" style="margin-top:8px">· 这就是「打开 FCC」的做法：把飞控里记录的地区码写成美国（840）。<br>' +
    '· 注意：这只改参数里的地区码，**能不能真生效取决于固件与飞机自身判定**；写完请点「读取当前值」回读确认。<br>' +
    '· 部分地区码（344 香港 / 643 俄罗斯）仅供对照，不保证合法可用。</div>';
  el.innerHTML = html;
}

async function qkFactory() {
  if (!await askConfirm('恢复出厂参数：把页面上带默认值的开关/滑块写回参数表默认值。\n\n不会重置激活状态、账号、校准数据。\n确定继续？')) return;
  toast('正在恢复出厂参数…');
  const r = await call('fc_factory_restore');
  if (r && r.ok) {
    toast(r.msg || '已恢复出厂参数');
  } else {
    toast((r && (r.msg || r.why)) || '恢复失败');
  }
  log('恢复出厂参数：' + ((r && r.msg) || (r && r.why) || '无返回'), r && r.ok ? 'ok' : 'warn');
  await qkRead();
}


async function fcAutoConnect() {
  toast('正在连接飞机（USB 直连优先）…');
  const r = await call('fc_auto_connect');
  if (r && r.ok) toast(r.msg || '已连接'); else toast((r && r.why) || '连接失败');
  log('连接飞机：' + ((r && (r.msg || r.why)) || '无返回'), r && r.ok ? 'ok' : 'warn');
  await fcStatus();
}

async function qkConnect() {
  toast('正在连接飞机（USB 直连优先）…');
  const r = await call('fc_auto_connect');
  if (r && r.ok) { toast(r.msg || '已连接'); } else { toast((r && r.why) || '连接失败'); }
  await qkStat();
}

async function qkStat() {
  const st = await call('fc_status');
  const el = document.getElementById('qkStat');
  if (!el) return;
  const on = st && st.connected;
  const lk = st && st.link;
  const model = st && st.model ? st.model : '';
  const exact = st && st.model_exact;
  el.innerHTML = (on ? '<span class="pill green">已连接</span>' : '<span class="pill red">未连接</span>') +
    '　链路：' + esc(lk === 'usb' ? 'USB 直连飞机（纯电脑）' : (lk === 'rc' ? '经遥控器 DUML' : '未连接')) +
    '　参数表：' + esc((st && st.table && st.table.count) || 0) + ' 条' +
    (model ? '　机型：<b>' + esc(model) + '</b>' + (exact ? ' <span class="pill green">已精确匹配</span>' : ' <span class="pill">按通用表</span>') : '') +
    (on ? '' : '<div class="sub" style="margin-top:6px">没连上：飞机没开机 / 该 USB 口不开放 DUML / DJI Assistant 2 占用串口 / 需要先在飞机上进入调参模式。</div>');
  await qkPreflight();
}

async function qkPreflight() {
  const el = document.getElementById('qkPreflight');
  if (!el) return;
  let pf = null;
  try { pf = await call('fc_preflight'); } catch (e) { }
  if (!pf || !pf.ok) { el.innerHTML = '<div class="sub">（体检结果拿不到）</div>'; return; }
  const items = pf.items || [];
  if (!items.length) {
    el.innerHTML = '<span class="pill green">环境正常</span> <div class="sub">没发现会挡住调参的因素。</div>';
    return;
  }
  let html = '';
  items.forEach(it => {
    const cls = it.level === 'bad' ? 'red' : '';
    html += '<div class="sub" style="margin:4px 0"><span class="pill ' + cls + '">' + esc(it.what) + '</span> ' + esc(it.why) + '</div>';
  });
  el.innerHTML = html;
}

async function qkLoad() {
  const q = await call('fc_quick');
  if (!q || !q.ok) { toast((q && q.why) || '载入失败'); return; }
  qkData = q;
  qkRender();
  await qkStat();
  const dp = document.getElementById('qkDropped');
  if (dp) {
    const rows = q.dropped || [];
    if (!rows.length) {
      dp.innerHTML = '<span class="pill green">全部适用</span> <div class="sub">本页列出的每一项在当前机型参数表里都存在。</div>';
    } else {
      let h = '<div class="sub">这些项在你这架飞机上<b>没有对应参数</b>（不同机型的参数集合不一样），所以这里不给你假开关：</div><table class="tbl"><tr><th>类型</th><th>参数</th><th>原因</th></tr>';
      rows.forEach(d => {
        h += '<tr><td>' + esc(d.kind) + '</td><td><b>' + esc(d.cn || d.name) + '</b><div class="sub mono">' + esc(d.name) + '</div></td><td class="sub">' + esc(d.why) + '</td></tr>';
      });
      dp.innerHTML = h + '</table>';
    }
  }
  log('简易调参：' + (q.switches || []).length + ' 个开关 / ' + (q.sliders || []).length + ' 个滑块' +
    (q.model ? '（机型 ' + q.model + '）' : ''), 'ok');
}

function qkRender() {
  const sw = document.getElementById('qkSwitches');
  const sl = document.getElementById('qkSliders');
  if (sw) {
    const groups = (qkData.groups || []).slice();
    const order = g => { const i = groups.indexOf(g); return i < 0 ? 99 : i; };
    const items = (qkData.switches || []).slice().sort((a, b) => order(a.group) - order(b.group));
    let html = '<table class="tbl"><tr><th>开关（中文名 / 参数原名）</th><th>当前</th><th>开/关值</th><th>操作</th></tr>';
    let lastG = null;
    items.forEach(s => {
      const g = s.group || '其他开关';
      if (g !== lastG) {
        html += '<tr class="grp"><td colspan="4"><b>' + esc(g) + '</b></td></tr>';
        lastG = g;
      }
      const cur = (s.name in qkVals) ? qkVals[s.name] : '—';
      const isOn = String(cur) !== '—' && Number(cur) === Number(s.on);
      const isOff = String(cur) !== '—' && Number(cur) === Number(s.off);
      const risk = s.risk === 'high' ? ' <span class="pill red">高风险</span>' : (s.risk === 'mid' ? ' <span class="pill">注意</span>' : '');
      html += '<tr><td><b>' + esc(s.cn) + '</b>' + risk +
        '<div class="sub mono">' + esc(s.name) + '　[' + esc(s.src || '') + ']</div>' +
        (s.note ? '<div class="sub">' + esc(s.note) + '</div>' : '') + '</td>' +
        '<td class="mono">' + esc(cur) + '</td>' +
        '<td class="mono">' + esc(s.on) + ' / ' + esc(s.off) + '</td>' +
        '<td style="white-space:nowrap">' +
        '<button class="btn ' + (isOn ? 'blue' : 'ghost') + '" onclick="qkSet(\'' + esc(s.name) + '\',' + Number(s.on) + ')">开</button> ' +
        '<button class="btn ' + (isOff ? 'blue' : 'ghost') + '" onclick="qkSet(\'' + esc(s.name) + '\',' + Number(s.off) + ')">关</button>' +
        '</td></tr>';
    });
    html += '</table>';
    sw.innerHTML = html;
  }
  if (sl) {
    const rows = (qkData.sliders || []).map(s => {
      const cur = (s.name in qkVals) ? qkVals[s.name] : s.def;
      const id = 'qks_' + s.name.replace(/[^A-Za-z0-9]/g, '_');
      return '<tr><td><b>' + esc(s.cn) + '</b>' +
        '<div class="sub mono">' + esc(s.name) + '　范围 ' + esc(s.min) + ' ~ ' + esc(s.max) + '</div></td>' +
        '<td class="mono" id="' + id + '_v">' + esc(cur === null || cur === undefined ? '—' : cur) + '</td>' +
        '<td style="min-width:220px"><input type="range" min="' + esc(s.min) + '" max="' + esc(s.max) + '" step="' + esc(s.step) +
        '" value="' + esc(cur === null || cur === undefined ? s.def : cur) + '" style="width:100%" ' +
        'oninput="document.getElementById(\'' + id + '_v\').textContent=this.value" ' +
        'onchange="qkSetRange(\'' + esc(s.name) + '\',this.value)"></td></tr>';
    }).join('');
    sl.innerHTML = '<table class="tbl"><tr><th>参数（原名）</th><th>当前</th><th>拉动调整（松手即写入）</th></tr>' + rows + '</table>';
  }
}

async function qkRead() {
  const r = await call('fc_quick_read');
  if (!r || !r.ok) { toast((r && r.why) || '读取失败'); return; }
  (r.items || []).forEach(i => { if (i.value !== null && i.value !== undefined) qkVals[i.name] = i.value; });
  qkRender();
  toast('已读取 ' + (r.items || []).length + ' 项');
}

async function qkSet(name, value) {
  const r = await call('fc_quick_set', name, value);
  if (r && r.ok) {
    qkVals[name] = (r.readback !== undefined && r.readback !== null) ? r.readback : value;
    toast(name.split('.').pop() + ' → ' + value + '（已回读 ' + qkVals[name] + '）');
  } else {
    toast((r && r.why) || '写入失败');
  }
  qkRender();
}

async function qkSetRange(name, value) {
  await qkSet(name, Number(value));
}

async function qkRevert() {
  const r = await call('fc_quick_revert');
  toast(r && r.ok ? '已还原改过的参数' : ((r && r.why) || '还原失败'));
  await qkRead();
}
