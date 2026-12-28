/* ===== camera + offline OCR (tesseract.js, bundled locally) ===== */
'use strict';

let tessWorker = null, tessLoading = null;

function setCamStatus(html) { document.getElementById('cam-status').innerHTML = html; }

function openCam() {
  document.getElementById('camwrap').classList.add('open');
  if (!document.getElementById('vf-img').src) setCamStatus('اضغط «صوّر الشريحة» وقرّب الكاميرا من الرقم');
}
function closeCam() { document.getElementById('camwrap').classList.remove('open'); }

async function getWorker() {
  if (tessWorker) return tessWorker;
  if (tessLoading) return tessLoading;
  tessLoading = (async () => {
    const w = await Tesseract.createWorker('eng', 1, {
      workerPath: 'worker.min.js',
      corePath: '.',
      langPath: '.',
      gzip: true,
      cacheMethod: 'none',
      workerBlobURL: false,
      logger: m => {
        if (m.status === 'recognizing text') setCamStatus('جاري قراءة الرقم… ' + Math.round(m.progress * 100) + '%');
      }
    });
    await w.setParameters({
      tessedit_char_whitelist: 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789-',
      tessedit_pageseg_mode: '11',
      preserve_interword_spaces: '0'
    });
    tessWorker = w;
    return w;
  })();
  return tessLoading;
}

/* ---- image preprocessing: upscale, grayscale, contrast stretch, otsu, invert ---- */
function preprocess(img) {
  const targetW = 1400;
  const scale = Math.max(1, targetW / img.width);
  const w = Math.round(img.width * scale), h = Math.round(img.height * scale);
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const ctx = c.getContext('2d');
  ctx.drawImage(img, 0, 0, w, h);
  const id = ctx.getImageData(0, 0, w, h);
  const d = id.data, n = w * h;
  const gray = new Uint8Array(n);
  let sum = 0;
  for (let i = 0, p = 0; i < d.length; i += 4, p++) {
    const g = (d[i] * 0.299 + d[i + 1] * 0.587 + d[i + 2] * 0.114) | 0;
    gray[p] = g; sum += g;
  }
  // contrast stretch on 2nd/98th percentile
  const hist = new Uint32Array(256);
  for (let p = 0; p < n; p++) hist[gray[p]]++;
  let lo = 0, hi = 255, acc = 0, t2 = n * 0.02, t98 = n * 0.98;
  for (let v = 0; v < 256; v++) { acc += hist[v]; if (acc >= t2) { lo = v; break; } }
  acc = 0;
  for (let v = 255; v >= 0; v--) { acc += hist[v]; if (acc >= n - t98) { hi = v; break; } }
  const span = Math.max(1, hi - lo);
  const stretched = new Uint8Array(n);
  for (let p = 0; p < n; p++) stretched[p] = Math.max(0, Math.min(255, ((gray[p] - lo) * 255 / span) | 0));

  // Otsu threshold
  const h2 = new Uint32Array(256);
  for (let p = 0; p < n; p++) h2[stretched[p]]++;
  let total = n, sumAll = 0;
  for (let v = 0; v < 256; v++) sumAll += v * h2[v];
  let wB = 0, sumB = 0, best = 0, thr = 128;
  for (let v = 0; v < 256; v++) {
    wB += h2[v]; if (!wB) continue;
    const wF = total - wB; if (!wF) break;
    sumB += v * h2[v];
    const mB = sumB / wB, mF = (sumAll - sumB) / wF;
    const between = wB * wF * (mB - mF) * (mB - mF);
    if (between > best) { best = between; thr = v; }
  }
  // text may be light-on-dark: decide by mean brightness of the two classes
  let darkSum = 0, darkN = 0, lightSum = 0, lightN = 0;
  for (let p = 0; p < n; p++) {
    if (stretched[p] <= thr) { darkSum += stretched[p]; darkN++; } else { lightSum += stretched[p]; lightN++; }
  }
  const invert = lightN > darkN; // background is the majority class; force background white
  const out = ctx.createImageData(w, h);
  for (let p = 0, i = 0; p < n; p++, i += 4) {
    let v = stretched[p] <= thr ? 0 : 255;
    if (invert) v = 255 - v;
    out.data[i] = out.data[i + 1] = out.data[i + 2] = v;
    out.data[i + 3] = 255;
  }
  ctx.putImageData(out, 0, 0);
  return c;
}

/* ---- candidate extraction + fuzzy match ---- */
function levenshtein(a, b) {
  if (a === b) return 0;
  const m = a.length, n = b.length;
  if (!m) return n; if (!n) return m;
  let prev = new Array(n + 1), cur = new Array(n + 1);
  for (let j = 0; j <= n; j++) prev[j] = j;
  for (let i = 1; i <= m; i++) {
    cur[0] = i;
    for (let j = 1; j <= n; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + cost);
    }
    [prev, cur] = [cur, prev];
  }
  return prev[n];
}

function bestMatches(rawText, limit) {
  const cleaned = (rawText || '').toUpperCase().replace(/[^A-Z0-9]/g, ' ');
  const tokens = cleaned.split(/\s+/).filter(t => t.length >= 4);
  const joined = cleaned.replace(/\s/g, '');
  const pool = [];
  ['omar', 'merged'].forEach(src => {
    (state.all[src] ? state.all[src].rows : []).forEach(r => {
      if (!pool.some(p => p.r.pn === r.pn)) pool.push({ src, r, key: norm(r.pn) });
    });
  });
  const scored = pool.map(p => {
    let d = levenshtein(joined, p.key);
    tokens.forEach(t => { d = Math.min(d, levenshtein(t, p.key)); });
    // allow OCR text to contain the pn as a substring
    if (joined.includes(p.key)) d = 0;
    return { ...p, dist: d, score: Math.max(0, 1 - d / Math.max(4, p.key.length)) };
  }).sort((a, b) => a.dist - b.dist);
  return scored.filter(s => s.dist <= Math.max(2, Math.round(s.key.length * 0.28))).slice(0, limit || 3);
}

async function runOCR(file) {
  const img = new Image();
  const url = URL.createObjectURL(file);
  img.src = url;
  await new Promise((res, rej) => { img.onload = res; img.onerror = rej; });

  const vfImg = document.getElementById('vf-img');
  vfImg.src = url; vfImg.style.display = 'block';
  document.getElementById('vf-empty').style.display = 'none';
  document.getElementById('cam-badge').textContent = 'جاري القراءة…';
  document.getElementById('cam-result').innerHTML = '';
  setCamStatus('<span class="spin"></span> بجهّز قارئ الأرقام…');

  const canvas = preprocess(img);
  let text = '', conf = 0, matches = [], passTexts = [];
  try {
    const w = await getWorker();
    setCamStatus('جاري قراءة الرقم…');
    // pass 1: الصورة الأصلية — pass 2: النسخة المعالجة (أبيض/أسود مكبّرة)
    const passes = [img, canvas];
    for (const src of passes) {
      let res;
      try { res = await w.recognize(src); } catch (e2) { continue; }
      const t = (res.data && res.data.text) || '';
      if (t.trim()) passTexts.push(t.trim());
      text = passTexts.join(' ');
      conf = Math.max(conf, (res.data && res.data.confidence) || 0);
      matches = matches.concat(bestMatches(t, 3));
    }
    matches.sort((a, b) => a.dist - b.dist);
    const uniq = [];
    matches.forEach(m => { if (!uniq.some(u => u.r.pn === m.r.pn)) uniq.push(m); });
    matches = uniq.slice(0, 3);
  } catch (e) {
    document.getElementById('cam-badge').textContent = 'تعذّرت القراءة';
    setCamStatus('القراءة الأوتوماتيكية مش متاحة على الجهاز ده — اكتب الرقم يدويًا');
    document.getElementById('cam-result').innerHTML =
      `<div class="block" style="margin-top:12px"><div class="hint" style="margin:0">${e.message || e}</div></div>`;
    return;
  }

  document.getElementById('cam-badge').textContent = 'تمت القراءة';
  const seen = [];
  text.replace(/\s+/g, ' ').trim().split(' ').forEach(t => { if (t && !seen.includes(t)) seen.push(t); });
  const shown = seen.join(' ').slice(0, 46);
  setCamStatus('نص القراءة: ' + (shown || '—') + (conf ? ' • دقة ' + Math.round(conf) + '%' : ''));

  const top = matches[0];
  let html = '';
  if (top) {
    const r = top.r;
    html += `<div class="resultcard">
      <div style="display:flex;align-items:center;gap:8px">
        <div style="width:20px;height:20px;border-radius:50%;background:#8FE3C9;display:flex;align-items:center;justify-content:center">
          <svg width="11" height="8" viewBox="0 0 12 9"><path d="M1 4.6 4.3 8 11 1.2" fill="none" stroke="#07110e" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg></div>
        <div style="font-size:13px;font-weight:900;color:#BDF3E2">أقرب شريحة في القائمة</div>
        <div style="margin-right:auto;font-size:10px;font-weight:800;color:#0A1410;background:#8FE3C9;padding:2px 8px;border-radius:20px">${Math.round(top.score * 100)}%</div>
      </div>
      <div class="pn">${r.pn}</div>
      <div style="display:flex;align-items:center;gap:7px;margin-top:8px">
        <span class="tag ${r.type === 'uMCP' ? 'umcp' : 'emcp'}">${r.type}</span>
        <span class="tag pkg">باكدج ${r.pkg}</span><span class="man ${manClass(r.man)}">${r.man}</span>
        <span style="margin-right:auto;font-size:15px;font-weight:900;color:#E7C878;direction:ltr">${r.cap}</span>
      </div></div>`;
    if (matches.length > 1) {
      html += `<div style="margin-top:10px">` + matches.slice(1).map(m =>
        `<div class="cand" data-pn="${m.r.pn}" data-src="${m.src}"><span class="pn">${m.r.pn}</span><span class="sc">${Math.round(m.score * 100)}%</span></div>`).join('') + `</div>`;
    }
    html += `<div style="display:flex;gap:9px;margin-top:12px">
      <div class="btn" id="cam-open" style="height:48px">افتح التفاصيل</div>
      <div class="btn ghost" id="cam-edit" style="height:48px;flex:0 0 120px">تعديل الرقم</div></div>`;
  } else {
    html += `<div class="block" style="margin-top:12px"><div class="row"><div class="t">مفيش تطابق قريب</div><div class="pill grey">جرّب صورة أوضح</div></div>
      <div class="hint">نص اللي اتقرأ: ${(text || '').trim() || '—'}</div></div>
      <div class="btn" id="cam-edit" style="margin-top:12px;height:48px">اكتب الرقم يدويًا</div>`;
  }
  document.getElementById('cam-result').innerHTML = html;

  const openBtn = document.getElementById('cam-open');
  if (openBtn) openBtn.onclick = () => { closeCam(); setSource(top.src, true); openDetails(top.r); };
  document.querySelectorAll('.cand').forEach(el => el.onclick = () => {
    const r = rowByKey(el.dataset.src, el.dataset.pn);
    if (r) { closeCam(); setSource(el.dataset.src, true); openDetails(r); }
  });
  const editBtn = document.getElementById('cam-edit');
  if (editBtn) editBtn.onclick = () => {
    closeCam(); show('home');
    const q = document.getElementById('q');
    q.value = (top ? top.r.pn : (text || '').trim().split(/\s+/)[0] || '');
    state.q = q.value; render(); q.focus();
  };
}

document.addEventListener('DOMContentLoaded', () => {
  const input = document.getElementById('file-input');
  document.getElementById('cam-shoot').onclick = () => input.click();
  document.getElementById('cam-manual').onclick = () => { closeCam(); show('home'); document.getElementById('q').focus(); };
  input.addEventListener('change', async e => {
    const f = e.target.files && e.target.files[0];
    if (!f) return;
    try { await runOCR(f); } catch (err) { setCamStatus('حصل خطأ: ' + (err.message || err)); }
    input.value = '';
  });
});
