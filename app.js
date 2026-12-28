/* ===== قائمة أرقام شرائح ذاكرة الموبايلات — app core ===== */
'use strict';

const LS = {
  src: 'chips.src', fav: 'chips.fav', hist: 'chips.hist', filters: 'chips.filters'
};

const state = {
  src: localStorage.getItem(LS.src) || 'omar',
  q: '',
  rows: [],            // rows of current source
  all: { omar: null, merged: null },
  filters: { type: [], pkg: [], cap: [], man: [] },
  view: 'home',
  current: null
};

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
const norm = s => (s || '').toString().toUpperCase().replace(/[_\-–—\s]/g, '');

function toast(msg) {
  const t = $('#toast');
  t.textContent = msg;
  t.classList.add('show');
  clearTimeout(t._h);
  t._h = setTimeout(() => t.classList.remove('show'), 1800);
}

function manClass(m) {
  const s = (m || '').toLowerCase();
  if (s.includes('samsung') && !s.includes('/')) return 'm-sam';
  if (s.includes('hynix')) return 'm-hyn';
  if (s.includes('sandisk')) return 'm-san';
  if (s.includes('micron')) return 'm-mic';
  if (s.includes('toshiba') || s.includes('kioxia')) return 'm-tos';
  if (s.includes('kingston') || s.includes('biwin')) return 'm-oth';
  return 'm-oth';
}

/* ---------- data ---------- */
async function boot() {
  try {
    let o, m;
    try {
      [o, m] = await Promise.all([
        fetch('omar.json').then(r => r.json()),
        fetch('merged.json').then(r => r.json())
      ]);
    } catch (e1) {
      if (window.__DATA && window.__DATA.omar && window.__DATA.merged) { o = window.__DATA.omar; m = window.__DATA.merged; }
      else throw e1;
    }
    state.all.omar = o; state.all.merged = m;
    $('#src-omar-n').textContent = o.count + ' شريحة';
    $('#src-merged-n').textContent = m.count + ' شريحة';
    setSource(state.src, true);
  } catch (e) {
    $('#results').innerHTML = '<div class="empty"><div class="big">تعذّر تحميل البيانات</div><div class="sm">' + e.message + '</div></div>';
  }
}

function setSource(src, silent) {
  state.src = src;
  localStorage.setItem(LS.src, src);
  state.rows = (state.all[src] || { rows: [] }).rows;
  $$('#sources .src').forEach(el => el.classList.toggle('on', el.dataset.src === src));
  const on = $('#sources .src.on');
  $$('#sources .src').forEach(el => { const c = el.querySelector('.chk'); if (c) c.remove(); });
  if (on) on.insertAdjacentHTML('afterbegin', '<div class="chk"><svg width="9" height="7" viewBox="0 0 10 8"><path d="M1 4.2 3.6 6.8 9 1.2" fill="none" stroke="#0A0C11" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg></div>');
  $('#srcLabel').textContent = (state.all[src] || {}).title || '';
  buildQuick();
  render();
  if (!silent) toast('المصدر: ' + ((state.all[src] || {}).title || ''));
}

/* ---------- filtering ---------- */
function filtered() {
  const q = norm(state.q);
  const qRaw = (state.q || '').trim();
  const qRev = /^[\d.]+\+[\d.]+$/.test(qRaw) ? norm(qRaw.split('+').reverse().join('+')) : null;
  const f = state.filters;
  return state.rows.filter(r => {
    if (f.type.length && !f.type.includes(r.type)) return false;
    if (f.pkg.length && !f.pkg.includes(r.pkg)) return false;
    if (f.cap.length && !f.cap.includes(r.cap)) return false;
    if (f.man.length && !f.man.includes(r.man)) return false;
    if (!q) return true;
    if (norm(r.pn).includes(q)) return true;
    if (norm(r.cap).includes(q)) return true;
    if (qRev && norm(r.cap) === qRev) return true;
    if (norm(r.man).includes(q)) return true;
    if (norm(r.type).includes(q)) return true;
    if (norm(r.pkg) === q) return true;
    return false;
  });
}

function countsBy(key) {
  const m = {};
  state.rows.forEach(r => { m[r[key]] = (m[r[key]] || 0) + 1; });
  return m;
}

function activeFilterCount() {
  const f = state.filters;
  return f.type.length + f.pkg.length + f.cap.length + f.man.length;
}

function buildQuick() {
  const c = countsBy('type'), p = countsBy('pkg');
  const total = state.rows.length;
  const chips = [
    { k: 'all', label: 'الكل', n: total, on: activeFilterCount() === 0 },
    { k: 'pkg', v: '221', label: '221', n: p['221'] || 0, on: state.filters.pkg.includes('221') },
    { k: 'pkg', v: '254', label: '254', n: p['254'] || 0, on: state.filters.pkg.includes('254') },
    { k: 'type', v: 'uMCP', label: 'uMCP', n: c['uMCP'] || 0, on: state.filters.type.includes('uMCP') },
    { k: 'type', v: 'eMCP', label: 'eMCP', n: c['eMCP'] || 0, on: state.filters.type.includes('eMCP') }
  ];
  const html = chips.map(x =>
    `<div class="chip ${x.on ? 'on' : ''}" data-k="${x.k}" data-v="${x.v || ''}">${x.label} <small>${x.n}</small></div>`
  );
  const filterChip = `<div class="chip" id="open-filters" style="border-color:rgba(231,200,120,.45);color:#E7C878">فلتر ${activeFilterCount() ? '<small style="color:#E7C878">' + activeFilterCount() + '</small>' : ''}</div>`;
  $('#quick').innerHTML = html[0] + filterChip + html.slice(1).join('');

  $$('#quick .chip[data-k]').forEach(el => el.onclick = () => {
    const k = el.dataset.k, v = el.dataset.v;
    if (k === 'all') { state.filters = { type: [], pkg: [], cap: [], man: [] }; }
    else {
      const arr = state.filters[k];
      const i = arr.indexOf(v);
      if (i >= 0) arr.splice(i, 1); else arr.push(v);
    }
    buildQuick(); render();
  });
  const of = $('#open-filters');
  if (of) of.onclick = openSheet;
}

function render() {
  const showRes = !!(state.q || '').trim() || activeFilterCount() > 0;
  document.body.classList.toggle('noquery', !showRes);
  const box0 = $('#results');
  if (!showRes) { box0.innerHTML = ''; return; }
  const rows = filtered();
  $('#count').textContent = rows.length;
  $('#countLabel').textContent = rows.length === 1 ? 'شريحة' : 'شريحة';
  const favSet = new Set(getFav().map(x => x.src + '|' + x.pn));
  const box = $('#results');
  if (!rows.length) {
    box.innerHTML = '<div class="empty"><div class="big">مفيش نتائج</div><div class="sm">جرّب رقم تاني أو امسح الفلاتر</div></div>';
    return;
  }
  const frag = document.createDocumentFragment();
  rows.forEach(r => {
    const d = document.createElement('div');
    d.className = 'card';
    d.innerHTML = `<div class="mid">
        <div class="pn">${r.pn}</div>
        <div class="meta"><span class="tag ${r.type === 'uMCP' ? 'umcp' : 'emcp'}">${r.type}</span>
        <span class="tag pkg">باكدج ${r.pkg}</span>${favSet.has(state.src + '|' + r.pn) ? '<span class="tag pkg" style="color:#E7C878">★</span>' : ''}</div>
      </div>
      <div class="cap"><b>${r.cap}</b><span>تخزين + رام</span></div>
      <div class="man ${manClass(r.man)}">${r.man}</div>`;
    d.onclick = () => openDetails(r);
    frag.appendChild(d);
  });
  box.innerHTML = '';
  box.appendChild(frag);
}

/* ---------- details ---------- */
function openDetails(r) {
  state.current = r;
  pushHistory(r);
  const fav = getFav().some(x => x.src === state.src && x.pn === r.pn);
  const rows = [
    ['النوع', r.type, 'ltr'], ['الباكدج', r.pkg, 'ltr'],
    ['سعة التخزين', r.storage != null ? r.storage + ' جيجا' : 'غير محدد', ''],
    ['سعة الرام', r.ram != null ? r.ram + ' جيجا' : 'غير محدد', ''],
    ['المصنع', r.man, 'ltr'], ['إصدار الذاكرة', r.ver, 'ltr'],
    ['نوع الرام', r.ramType, 'ltr'], ['السرعة', r.speed, '']
  ];
  const extra = [];
  if (r.src) extra.push(['المصدر', r.src]);
  if (r.group) extra.push(['كما في الملف', r.group]);
  if (r.page) extra.push(['صفحة الملف', r.page]);
  if (r.inPdf || r.inDocx) extra.push(['موجود في', [r.inPdf === 'نعم' ? 'الملف' : '', r.inDocx === 'نعم' ? 'بيانات الشركات' : ''].filter(Boolean).join(' + ') || '—']);
  if (r.capBasis) extra.push(['أساس السعة', r.capBasis === 'docx' ? 'بيانات الشركات' : r.capBasis]);

  $('#det-body').innerHTML = `
    <div class="hero">
      <svg width="58" height="58" viewBox="0 0 72 72" style="flex:0 0 58px">
        <defs><linearGradient id="dg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#F2D793"/><stop offset="1" stop-color="#B98F3B"/></linearGradient>
        <linearGradient id="db" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#161C29"/><stop offset="1" stop-color="#0A0E16"/></linearGradient></defs>
        <rect x="2" y="2" width="68" height="68" rx="16" fill="url(#db)" stroke="url(#dg)" stroke-width="1.4"/>
        <rect x="14" y="14" width="44" height="44" rx="8" fill="url(#dg)" fill-opacity=".14" stroke="url(#dg)" stroke-opacity=".7"/>
        <rect x="24" y="24" width="24" height="24" rx="5" fill="url(#dg)" fill-opacity=".28" stroke="url(#dg)" stroke-width="1.2"/>
        <path d="M30 24v-6M36 24v-6M42 24v-6M30 48v6M36 48v6M42 48v6M24 30h-6M24 36h-6M24 42h-6M48 30h6M48 36h6M48 42h6" stroke="url(#dg)" stroke-width="1.3" stroke-linecap="round"/>
      </svg>
      <div style="flex:1;min-width:0">
        <div class="pn">${r.pn}</div>
        <div class="sub"><span class="tag ${r.type === 'uMCP' ? 'umcp' : 'emcp'}">${r.type}</span>
        <span class="tag pkg">باكدج ${r.pkg}</span><span class="man ${manClass(r.man)}">${r.man}</span></div>
      </div>
    </div>

    <div class="grid">
      ${rows.map(([k, v, cls]) => `<div class="cell"><div class="k">${k}</div><div class="v ${cls}">${v || 'غير محدد'}</div></div>`).join('')}
    </div>

    ${extra.length ? `<div class="sec"><div class="label"><i></i>بيانات إضافية</div>
      <div class="block">${extra.map(([k, v]) => `<div class="row" style="padding:3px 0"><div class="t" style="font-size:12.5px;color:#AEB6C6">${k}</div><div class="hint" style="margin:0">${v}</div></div>`).join('')}</div></div>` : ''}

    ${r.notes ? `<div class="sec"><div class="label"><i></i>ملاحظات</div><div class="block"><div class="hint" style="margin:0">${r.notes}</div></div></div>` : ''}
    <div style="height:70px"></div>`;

  const heartOn = `<svg width="19" height="19" viewBox="0 0 19 19"><path d="M9.5 16.4S1.4 11.6 1.4 6.7A4.1 4.1 0 0 1 9.5 5a4.1 4.1 0 0 1 8.1 1.7c0 4.9-8.1 9.7-8.1 9.7Z" fill="#E7C878" stroke="#E7C878" stroke-width="1.4"/></svg>`;
  const heartOff = `<svg width="19" height="19" viewBox="0 0 19 19"><path d="M9.5 16.4S1.4 11.6 1.4 6.7A4.1 4.1 0 0 1 9.5 5a4.1 4.1 0 0 1 8.1 1.7c0 4.9-8.1 9.7-8.1 9.7Z" fill="none" stroke="#0A0C11" stroke-width="1.6"/></svg>`;
  const b = $('#det-fav2');
  b.innerHTML = (fav ? heartOn : heartOff) + (fav ? 'في المفضلة' : 'أضف للمفضلة');
  b.onclick = () => { toggleFav(r); openDetails(r); };

  $('#det-fav').onclick = () => { toggleFav(r); openDetails(r); toast(getFav().some(x => x.pn === r.pn) ? 'اتضافت للمفضلة' : 'اتشالت من المفضلة'); };
  $('#det-share').onclick = () => shareChip(r);
  show('details');
}

function shareChip(r) {
  const txt = `${r.pn}\n${r.type} • باكدج ${r.pkg} • ${r.cap} (تخزين + رام)\nالمصنع: ${r.man}\nمن برنامج «قائمة أرقام شرائح ذاكرة الموبايلات» — إعداد عمر صلاح عيد`;
  if (navigator.share) navigator.share({ text: txt }).catch(() => {});
  else if (navigator.clipboard) navigator.clipboard.writeText(txt).then(() => toast('اتنسخ'));
  else toast('المشاركة مش متاحة');
}

/* ---------- favorites & history ---------- */
function getFav() { try { return JSON.parse(localStorage.getItem(LS.fav) || '[]'); } catch (e) { return []; } }
function toggleFav(r) {
  let f = getFav();
  const i = f.findIndex(x => x.src === state.src && x.pn === r.pn);
  if (i >= 0) f.splice(i, 1); else f.unshift({ src: state.src, pn: r.pn });
  localStorage.setItem(LS.fav, JSON.stringify(f));
}
function getHist() { try { return JSON.parse(localStorage.getItem(LS.hist) || '[]'); } catch (e) { return []; } }
function pushHistory(r) {
  let h = getHist().filter(x => !(x.src === state.src && x.pn === r.pn));
  h.unshift({ src: state.src, pn: r.pn, t: Date.now() });
  localStorage.setItem(LS.hist, JSON.stringify(h.slice(0, 60)));
}

function rowByKey(src, pn) {
  const d = state.all[src]; if (!d) return null;
  return d.rows.find(x => x.pn === pn) || null;
}

function renderListInto(el, items, emptyMsg) {
  if (!items.length) { el.innerHTML = `<div class="empty"><div class="big">${emptyMsg}</div><div class="sm">اللي تفتحه أو تحطه في المفضلة هيظهر هنا</div></div>`; return; }
  el.innerHTML = items.map(it => {
    const r = it.row; if (!r) return '';
    return `<div class="card" data-src="${it.src}" data-pn="${r.pn}">
      <div class="mid"><div class="pn">${r.pn}</div>
      <div class="meta"><span class="tag ${r.type === 'uMCP' ? 'umcp' : 'emcp'}">${r.type}</span><span class="tag pkg">باكدج ${r.pkg}</span>
      <span class="tag pkg">${it.src === 'omar' ? 'بحث عمر' : 'البحث الجديد'}</span></div></div>
      <div class="cap"><b>${r.cap}</b><span>تخزين + رام</span></div>
      <div class="man ${manClass(r.man)}">${r.man}</div></div>`;
  }).join('');
  $$('.card', el).forEach(c => c.onclick = () => {
    const src = c.dataset.src, pn = c.dataset.pn;
    const r = rowByKey(src, pn); if (!r) return;
    const prev = state.src; setSource(src, true); state.currentSrcBackup = prev;
    openDetails(r);
  });
}

function renderFav() {
  renderListInto($('#fav-list'), getFav().map(x => ({ src: x.src, pn: x.pn, row: rowByKey(x.src, x.pn) })).filter(x => x.row), 'مفيش مفضلة');
}
function renderHist() {
  renderListInto($('#hist-list'), getHist().map(x => ({ src: x.src, pn: x.pn, row: rowByKey(x.src, x.pn) })).filter(x => x.row), 'السجل فاضي');
}

/* ---------- navigation ---------- */
const screens = { home: '#scr-home', details: '#scr-details', fav: '#scr-fav', hist: '#scr-hist' };
function show(name) {
  state.view = name;
  Object.entries(screens).forEach(([k, sel]) => $(sel).classList.toggle('active', k === name));
  $$('#dock .it').forEach(el => el.classList.toggle('on', el.dataset.tab === (name === 'details' ? 'home' : name)));
  document.getElementById('dock').style.display = (name === 'details') ? 'none' : 'flex';
  if (name === 'fav') renderFav();
  if (name === 'hist') renderHist();
  const sc = $(screens[name]); if (sc) sc.scrollTop = 0;
}

function back() {
  if (state.view === 'details') {
    if (state.currentSrcBackup) { setSource(state.currentSrcBackup, true); state.currentSrcBackup = null; }
    show('home');
  } else if (state.view !== 'home') show('home');
  else history.length && history.back();
}

/* ---------- filter sheet ---------- */
function openSheet() {
  const caps = countsBy('cap'), mans = countsBy('man'), types = countsBy('type'), pkgs = countsBy('pkg');
  const capOrder = Object.keys(caps).sort((a, b) => {
    const pa = a.split('+').map(Number), pb = b.split('+').map(Number);
    return (pb[0] - pa[0]) || (pb[1] - pa[1]);
  });
  $('#f-type').innerHTML = Object.entries(types).map(([k, n]) =>
    `<div class="opt ${state.filters.type.includes(k) ? 'on' : ''}" data-k="type" data-v="${k}"><span class="bx">${state.filters.type.includes(k) ? tick() : ''}</span>${k} <small>${n}</small></div>`).join('');
  $('#f-pkg').innerHTML = Object.entries(pkgs).sort().map(([k, n]) =>
    `<div class="opt ${state.filters.pkg.includes(k) ? 'on' : ''}" data-k="pkg" data-v="${k}"><span class="bx">${state.filters.pkg.includes(k) ? tick() : ''}</span>${k} <small>${n}</small></div>`).join('');
  $('#f-cap').innerHTML = capOrder.map(k =>
    `<div class="cap2 ${state.filters.cap.includes(k) ? 'on' : ''}" data-k="cap" data-v="${k}">${k} <small>${caps[k]}</small></div>`).join('');
  $('#f-man').innerHTML = Object.entries(mans).sort((a, b) => b[1] - a[1]).map(([k, n]) =>
    `<div class="cap2 ${state.filters.man.includes(k) ? 'on' : ''}" data-k="man" data-v="${k}" style="justify-content:center">${k} <small>${n}</small></div>`).join('');

  $$('#sheetwrap [data-k]').forEach(el => el.onclick = () => {
    const k = el.dataset.k, v = el.dataset.v;
    const arr = state.filters[k], i = arr.indexOf(v);
    if (i >= 0) arr.splice(i, 1); else arr.push(v);
    openSheet();
  });
  const fN = document.getElementById('opt-fav-n'); if (fN) fN.textContent = getFav().length + ' محفوظ';
  const hN = document.getElementById('opt-hist-n'); if (hN) hN.textContent = getHist().length + ' زيارة';
  $('#apply-filters').textContent = 'اعرض ' + filtered().length + ' نتيجة';
  $('#sheetwrap').classList.add('open');
}
const tick = () => '<svg width="10" height="8" viewBox="0 0 10 8"><path d="M1 4.2 3.6 6.8 9 1.2" fill="none" stroke="#0A0C11" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>';

/* ---------- البحث بالصوت ---------- */
function startVoice() {
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SR) { toast('البحث بالصوت مش مدعوم في المتصفح ده — اكتب الرقم'); return; }
  try {
    const r = new SR();
    r.lang = 'en-US'; r.interimResults = false; r.maxAlternatives = 1;
    r.onresult = ev => {
      const t = (ev.results[0][0].transcript || '').replace(/\s+/g, '');
      const q = $('#q'); q.value = t; state.q = t; render();
      toast('اتقال: ' + t);
    };
    r.onerror = () => toast('الصوت مش متاح — اكتب الرقم');
    r.start();
    toast('اتكلم دلوقتي…');
  } catch (e) { toast('البحث بالصوت مش متاح على الجهاز ده'); }
}

/* ---------- مسح الباركود ---------- */
function startScan() {
  if (!('BarcodeDetector' in window)) {
    toast('مسح الرمز مش مدعوم على الجهاز ده — استخدم «بحث بالصورة»');
    return;
  }
  const inp = document.createElement('input');
  inp.type = 'file'; inp.accept = 'image/*'; inp.capture = 'environment';
  inp.onchange = async () => {
    const f = inp.files && inp.files[0];
    if (!f) return;
    try {
      const det = new window.BarcodeDetector({ formats: ['code_128', 'code_39', 'code_93', 'ean_13', 'qr_code', 'data_matrix', 'itf'] });
      const bmp = await createImageBitmap(f);
      const codes = await det.detect(bmp);
      if (codes && codes.length) {
        const v = (codes[0].rawValue || '').trim();
        const q = $('#q'); q.value = v; state.q = v; render();
        toast('اتقرأ الرمز: ' + v);
      } else { toast('مفيش باركود واضح — جرّب «بحث بالصورة»'); }
    } catch (e) { toast('مسح الرمز فشل — جرّب «بحث بالصورة»'); }
  };
  inp.click();
}

/* ---------- wire up ---------- */
document.addEventListener('DOMContentLoaded', () => {
  boot();
  $('#q').addEventListener('input', e => { state.q = e.target.value; render(); });
  $('#sources').addEventListener('click', e => {
    const el = e.target.closest('.src'); if (el) setSource(el.dataset.src);
  });
  $('#go-cam').onclick = openCam;
  $('#det-back').onclick = back;
  $('#fav-back').onclick = () => show('home');
  $('#hist-back').onclick = () => show('home');
  $('#hist-clear').onclick = () => { localStorage.setItem(LS.hist, '[]'); renderHist(); toast('اتمسح السجل'); };
  $('#dock').addEventListener('click', e => {
    const it = e.target.closest('.it'); if (!it) return;
    if (it.dataset.tab === 'cam') return openCam();
    show(it.dataset.tab);
  });
  $('#sheet-dim').onclick = () => $('#sheetwrap').classList.remove('open');
  $('#apply-filters').onclick = () => { $('#sheetwrap').classList.remove('open'); buildQuick(); render(); };
  $('#clear-filters').onclick = () => { state.filters = { type: [], pkg: [], cap: [], man: [] }; openSheet(); buildQuick(); render(); };
  // ---- تصميم محمد صلاح: الإعدادات / بحث الآن / الصوت / الباركود ----
  const optsBtn = $('#open-opts');
  if (optsBtn) optsBtn.onclick = () => openSheet();
  const goBtn = $('#go-search');
  const qEl = $('#q');
  function doSearch() {
    if (!qEl.value.trim()) { qEl.focus(); toast('اكتب رقم الشريحة أو السعة الأول'); return; }
    qEl.blur(); render();
    const rp = document.querySelector('.respanel');
    if (rp) document.getElementById('scr-home').scrollTo({ top: rp.offsetTop - 8, behavior: 'smooth' });
  }
  if (goBtn) goBtn.onclick = doSearch;
  if (qEl) qEl.addEventListener('keydown', e => {
    if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); doSearch(); }
  });

  const favRow = $('#opt-fav'), histRow = $('#opt-hist'), camRow = $('#opt-cam'), verRow = $('#opt-ver');
  if (favRow) favRow.onclick = () => { $('#sheetwrap').classList.remove('open'); show('fav'); };
  if (histRow) histRow.onclick = () => { $('#sheetwrap').classList.remove('open'); show('hist'); };
  if (camRow) camRow.onclick = () => { $('#sheetwrap').classList.remove('open'); openCam(); };
  if (verRow) verRow.onclick = () => toast('الإصدار 1.8 (9)');

  const voiceBtn = $('#go-voice');
  if (voiceBtn) voiceBtn.onclick = startVoice;
  const scanBtn = $('#go-scan');
  if (scanBtn) scanBtn.onclick = startScan;
  $('#cam-close').onclick = closeCam;
  document.addEventListener('backbutton', back, false);
  window.__appBack = function () {
    var cw = document.getElementById('camwrap');
    if (cw && cw.classList.contains('open')) { closeCam(); return true; }
    var sw = document.getElementById('sheetwrap');
    if (sw && sw.classList.contains('open')) { sw.classList.remove('open'); return true; }
    if (state.view !== 'home') { back(); return true; }
    return false;
  };
});


/* ---------- PWA: التثبيت + العمل أوفلاين ---------- */
let installEvt = null;
const isStandalone = () => window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true;
const isIOS = () => /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
function paintInstall() {
  const lb = document.getElementById('install-label'), sub = document.getElementById('install-sub');
  if (!lb) return;
  if (isStandalone()) { lb.textContent = 'التطبيق متثبت'; sub.textContent = 'شغّال من الشاشة الرئيسية'; }
  else if (installEvt) { lb.textContent = 'تثبيت على الشاشة الرئيسية'; sub.textContent = 'اضغط هنا'; }
  else { lb.textContent = 'تثبيت على الشاشة الرئيسية'; sub.textContent = isIOS() ? 'آيفون / آيباد' : 'أندرويد'; }
}
function installHint(txt) {
  const el = document.getElementById('install-hint');
  if (!el) return;
  el.style.display = 'block'; el.innerHTML = txt;
}
async function doInstall() {
  if (isStandalone()) { toast('التطبيق متثبت بالفعل'); return; }
  if (installEvt) {
    try {
      installEvt.prompt();
      const r = await installEvt.userChoice;
      installEvt = null;
      if (r && r.outcome === 'accepted') toast('جاري تثبيت التطبيق…');
      paintInstall();
      return;
    } catch (e) { installEvt = null; }
  }
  if (isIOS()) {
    installHint('على الآيفون: اضغط زر <b>المشاركة</b> في سفاري (مربّع فيه سهم لأعلى) ← <b>إضافة إلى الشاشة الرئيسية</b> ← <b>إضافة</b>.');
    toast('آيفون: مشاركة ← إضافة إلى الشاشة الرئيسية');
    return;
  }
  installHint('من قائمة المتصفح <b>⋮</b> اختر <b>«تثبيت التطبيق»</b> أو <b>«إضافة إلى الشاشة الرئيسية»</b>.');
  toast('من قائمة المتصفح ⋮ اختر «تثبيت التطبيق»');
}
window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); installEvt = e; paintInstall(); });
window.addEventListener('appinstalled', () => { installEvt = null; toast('تم تثبيت التطبيق'); paintInstall(); });
document.addEventListener('DOMContentLoaded', () => {
  const ib = document.getElementById('opt-install');
  if (ib) ib.onclick = doInstall;
  paintInstall();
});
if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => {}));
}
