/* دانلودر شخصی — مشتری Cobalt API */
const $ = (s) => document.querySelector(s);
const KEY = 'mydl.cfg.v1';
const DEFAULT = {
  apiBase: 'https://cobalt-my-dl-2026.onrender.com',
  apiKey: '',
  quality: '720',
  mode: 'auto',
  audioFormat: 'mp3',
  filenameStyle: 'pretty'
};

const load = () => {
  try { return { ...DEFAULT, ...(JSON.parse(localStorage.getItem(KEY)) || {}) }; }
  catch { return { ...DEFAULT }; }
};
let cfg = load();
let deferredPrompt = null;
let busy = false;

function saveCfg() {
  cfg = {
    apiBase: $('#apiBase').value.trim(),
    apiKey: $('#apiKey').value.trim(),
    quality: $('#quality').value,
    mode: $('#mode').value,
    audioFormat: $('#audioFormat').value,
    filenameStyle: $('#filenameStyle').value
  };
  localStorage.setItem(KEY, JSON.stringify(cfg));
  paintSettings();
  setStatus('تنظیمات ذخیره شد.', 'ok');
}

function paintSettings() {
  $('#apiBase').value = cfg.apiBase;
  $('#apiKey').value = cfg.apiKey;
  $('#quality').value = cfg.quality;
  $('#mode').value = cfg.mode;
  $('#audioFormat').value = cfg.audioFormat;
  $('#filenameStyle').value = cfg.filenameStyle;
  const on = !!cfg.apiBase;
  $('#dot').className = 'dot ' + (on ? 'on' : 'off');
  $('#apiLabel').textContent = on ? 'سرور متصل: ' + hostOf(cfg.apiBase) : 'سرور تنظیم نشده';
}

function hostOf(u) { try { return new URL(u).host; } catch { return u; } }

function setStatus(text, kind = '') {
  const el = $('#status');
  el.textContent = text;
  el.className = 'show ' + kind;
}

function setBusy(v) {
  busy = v;
  $('#goBtn').disabled = v;
  $('#goBtn').textContent = v ? 'در حال پردازش…' : 'دریافت فایل';
  if (!v) { $('#bar').className = 'bar'; $('#barFill').style.width = '0%'; }
}

function extractUrl(raw) {
  const m = String(raw || '').match(/https?:\/\/[^\s<>"']+/);
  if (!m) return '';
  return m[0].replace(/[.,;!؟]+$/, '');
}

function options(url) {
  const o = {
    url,
    downloadMode: cfg.mode,
    videoQuality: cfg.quality === 'audio' ? 'max' : cfg.quality,
    audioFormat: cfg.audioFormat,
    filenameStyle: cfg.filenameStyle,
    youtubeVideoCodec: 'h264',
    youtubeVideoContainer: 'mp4',
    alwaysProxy: true
  };
  if (cfg.mode === 'audio' || cfg.quality === 'audio') o.downloadMode = 'audio';
  return o;
}

async function callCobalt(url) {
  if (!cfg.apiBase) throw new Error('در تنظیمات، آدرس سرور Cobalt را وارد کنید.');
  const base = cfg.apiBase.replace(/\/+$/, '');
  const headers = { 'Accept': 'application/json', 'Content-Type': 'application/json' };
  if (cfg.apiKey) headers.Authorization = 'Api-Key ' + cfg.apiKey;
  const res = await fetch(base + '/', { method: 'POST', headers, body: JSON.stringify(options(url)) });
  let data;
  try { data = await res.json(); }
  catch { throw new Error('سرور پاسخ نامعتبر داد (کد ' + res.status + '). آدرس API را چک کنید.'); }
  if (!res.ok) throw new Error('خطای سرور (' + res.status + '): ' + (data.error?.code || JSON.stringify(data)));
  return data;
}

async function saveFile(url, filename) {
  const a = document.createElement('a');
  try {
    const res = await fetch(url);
    if (!res.ok) throw new Error('HTTP ' + res.status);
    const total = Number(res.headers.get('Content-Length') || res.headers.get('Estimated-Content-Length') || 0);
    const reader = res.body.getReader();
    const chunks = [];
    let got = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      chunks.push(value);
      got += value.length;
      if (total) {
        const pct = Math.min(99, Math.round(got / total * 100));
        $('#bar').className = 'bar show';
        $('#barFill').style.width = pct + '%';
        setStatus('در حال دانلود… ' + pct + '%');
      }
    }
    const blob = new Blob(chunks, { type: res.headers.get('Content-Type') || 'application/octet-stream' });
    const objectUrl = URL.createObjectURL(blob);
    a.href = objectUrl;
    a.download = filename || 'download';
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(objectUrl), 120000);
    $('#barFill').style.width = '100%';
    return true;
  } catch {
    // fallback: باز کردن مستقیم لینک (در بعضی مرورگرها با CORS مشکل میشود)
    a.href = url;
    a.download = filename || 'download';
    a.target = '_blank';
    a.rel = 'noopener';
    document.body.appendChild(a);
    a.click();
    a.remove();
    return false;
  }
}

const ERR = {
  'error.url.parse': 'لینک نامعتبر است.',
  'error.url.empty': 'لینکی وارد نشده.',
  'error.url.invalid': 'لینک نامعتبر است.',
  'error.service.unsupported': 'این سرویس توسط سرور پشتیبانی نمیشود.',
  'error.video.notFound': 'ویدیو پیدا نشد (خصوصی یا حذف شده؟).',
  'error.video.ageRestricted': 'محتوای محدودیت سنی دارد. کوکی را در سرور تنظیم کنید.',
  'error.youtube.signIn': 'یوتیوب نیاز به ورود دارد.',
  'error.instagram.private': 'این حساب خصوصی است؛ کوکی اینستاگرام را روی سرور بگذارید.',
  'error.instagram.ageRestricted': 'محتوای اینستاگرام محدودیت سنی دارد.',
  'error.auth.missing': 'سرور نیاز به کلید API دارد. آن را در تنظیمات وارد کنید.',
  'error.rateLimit': 'سرور موقتاً شلوغ است. کمی صبر کنید.',
  'error.api.rate_exceeded': 'درخواست‌ها زیاد شده؛ یک دقیقه صبر کنید.',
  'error.api.unreachable': 'سرور در دسترس نیست (VPN / آدرس API را چک کنید).'
};
function errText(code, ctx) {
  if (code === 'error.api.fetch.fail') {
    if (ctx?.service === 'youtube') {
      return 'یوتیوب روی این سرور در دسترس نیست (سرور IP دیتاسنتر دارد). فعلاً فقط اینستاگرام فعال است.';
    }
    return 'سرور نتوانست محتوا را بگیرد. لینک را چک کنید یا کمی بعد دوباره تلاش کنید.';
  }
  return ERR[code] || ('خطا: ' + code);
}

function itemNode(item, i) {
  const box = document.createElement('div');
  box.className = 'item';
  if (item.thumb) {
    const img = document.createElement('img');
    img.className = 'thumb'; img.src = item.thumb; img.alt = '';
    box.appendChild(img);
  }
  const meta = document.createElement('div');
  meta.className = 'meta';
  const b = document.createElement('b');
  b.textContent = (item.type === 'photo' ? 'عکس' : item.type === 'gif' ? 'GIF' : 'ویدیو') + ' ' + (i + 1);
  const small = document.createElement('span');
  small.textContent = (item.type === 'photo' ? 'تصویر جداگانه' : 'فایلرسانه');
  meta.append(b, small);
  box.appendChild(meta);
  const btn = document.createElement('button');
  btn.className = 'mini'; btn.textContent = 'دانلود';
  btn.onclick = async () => {
    btn.disabled = true;
    setStatus('در حال دانلود…');
    const name = 'media-' + (i + 1) + (item.type === 'photo' ? '.jpg' : item.type === 'gif' ? '.gif' : '.mp4');
    await saveFile(item.url, name);
    setStatus('ذخیره شد: ' + name, 'ok');
    btn.disabled = false;
  };
  box.appendChild(btn);
  return box;
}

function showPicker(data) {
  const r = $('#result');
  r.innerHTML = '';
  const title = document.createElement('div');
  title.className = 'hint';
  title.textContent = data.picker.length + ' فایل پیدا شد (مثلاً اسلاید اینستاگرام). هر کدام را جدا دانلود کن:';
  r.appendChild(title);
  data.picker.forEach((it, i) => r.appendChild(itemNode(it, i)));
  if (data.audio) r.appendChild(itemNode({ type: 'video', url: data.audio, thumb: '' }, data.picker.length));
  r.className = 'result show';
}

function showLocalProcessing(data) {
  const r = $('#result');
  r.innerHTML = '';
  const p = document.createElement('div');
  p.className = 'hint';
  p.textContent = 'سرور این فایل را به صورت تکه ای فرستاد (' + data.type + '). لینک های زیر را باز و ذخیره کن:';
  r.appendChild(p);
  (data.tunnel || []).forEach((u, i) => {
    const box = document.createElement('div'); box.className = 'item';
    const m = document.createElement('div'); m.className = 'meta';
    const b = document.createElement('b'); b.textContent = 'قسمت ' + (i + 1);
    m.appendChild(b); box.appendChild(m);
    const btn = document.createElement('button'); btn.className = 'mini'; btn.textContent = 'دانلود';
    btn.onclick = () => saveFile(u, 'part-' + (i + 1));
    box.appendChild(btn); r.appendChild(box);
  });
  r.className = 'result show';
}

async function run(raw) {
  if (busy) return;
  const url = extractUrl(raw);
  if (!url) { setStatus('لطفاً یک لینک معتبر بچسبونید.', 'err'); return; }
  $('#result').className = 'result';
  $('#result').innerHTML = '';
  setBusy(true);
  setStatus('در حال ارتباط با سرور…');
  try {
    const data = await callCobalt(url);
    if (data.status === 'error') { setStatus(errText(data.error?.code, data.error?.context), 'err'); return; }
    if (data.status === 'picker') { showPicker(data); setStatus('پیدا شد. فایل مورد نظرتو انتخاب کن.', 'ok'); return; }
    if (data.status === 'local-processing') { showLocalProcessing(data); setStatus('فایل به صورت تکه ای آماده شد.', 'ok'); return; }
    if (data.status === 'tunnel' || data.status === 'redirect') {
      setStatus('در حال دانلود…');
      const direct = await saveFile(data.url, data.filename || 'download');
      setStatus(direct ? 'تمام! فایل ذخیره شد.' : 'مرورگر لینک را باز کرد؛ اگر دانلود نشد دوباره تلاش کن.', direct ? 'ok' : '');
      return;
    }
    setStatus('پاسخ ناشناخته از سرور: ' + (data.status || '—'), 'err');
  } catch (e) {
    const msg = String(e.message || e);
    setStatus(msg.includes('Failed to fetch') ? 'سرور در دسترس نیست. VPN و آدرس API را چک کنید.' : msg, 'err');
  } finally { setBusy(false); }
}

$('#goBtn').addEventListener('click', () => run($('#link').value));
$('#link').addEventListener('keydown', (e) => { if (e.key === 'Enter') run($('#link').value); });
$('#saveBtn').addEventListener('click', saveCfg);
['quality', 'mode'].forEach(id => $('#' + id).addEventListener('change', saveCfg));

if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});

window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault(); deferredPrompt = e;
  $('#installBtn').hidden = false;
});
$('#installBtn').addEventListener('click', async () => {
  if (!deferredPrompt) return;
  deferredPrompt.prompt();
  await deferredPrompt.userChoice;
  deferredPrompt = null;
  $('#installBtn').hidden = true;
});

// پشتیبانی از Share Target اندروید
const q = new URLSearchParams(location.search);
const shared = q.get('url') || q.get('text') || '';
if (shared) {
  const u = extractUrl(shared);
  if (u) { $('#link').value = u; setTimeout(() => run(u), 300); }
}

paintSettings();
