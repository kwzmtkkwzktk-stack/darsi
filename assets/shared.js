'use strict';
const $ = (id) => document.getElementById(id);
const esc = (v) =>
  String(v ?? '').replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]
  );
function icon(name, size = 20, fill = false) {
  return `<svg aria-hidden="true" width="${size}" height="${size}" viewBox="0 0 24 24" stroke="currentColor" fill="${fill ? 'currentColor' : 'none'}" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">${icons[name] || ''}</svg>`;
}
function smallBtn(a, name, title, id = '', extra = '', size = 19) {
  return `<button type="button" class="icon-btn ${extra}" data-act="${a}" data-id="${esc(id)}" aria-label="${esc(title)}" title="${esc(title)}">${icon(name, size)}</button>`;
}
function brand() {
  return `<span class="brand"><img alt="" src="assets/mark.svg" width="46" height="46"><span><strong>ابن الهيثم</strong><small>جامعة بغداد · قسم الكيمياء</small></span></span>`;
}
function initials(name) {
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((n) => n[0])
    .join(' ');
}
function avatar(name, cls = '') {
  const tone = ['jade', 'lilac', 'amber', 'blue'][
    Array.from(name).reduce((n, c) => n + c.charCodeAt(0), 0) % 4
  ];
  return `<span aria-hidden="true" class="avatar ${cls || tone}">${esc(initials(name))}</span>`;
}
function glyph(symbol, color = 'jade', size = 20) {
  return `<span class="glyph ${color}">${icon(symbol, size)}</span>`;
}
function empty(symbol, title, hint = '', extra = '') {
  return `<div class="empty">${glyph(symbol)}<b>${esc(title)}</b>${hint ? '<p>' + esc(hint) + '</p>' : ''}${extra}</div>`;
}
const zone = 'Asia/Baghdad';
const dateText = (date, options = { day: 'numeric', month: 'long', year: 'numeric' }) =>
  new Intl.DateTimeFormat('ar-IQ-u-nu-latn', { timeZone: zone, ...options }).format(new Date(date));
function when(d) {
  const secs = Math.floor((Date.now() - new Date(d).getTime()) / 1000);
  if (secs < 60) return 'الآن';
  if (secs < 86400)
    return new Intl.RelativeTimeFormat('ar-IQ-u-nu-latn').format(
      -Math.floor(secs < 3600 ? secs / 60 : secs / 3600),
      secs < 3600 ? 'minute' : 'hour'
    );
  return dateText(d, { day: 'numeric', month: 'long' });
}
function localGet(key) {
  try {
    return localStorage.getItem('ih.' + key);
  } catch {
    return null;
  }
}
function localSet(key, value) {
  try {
    localStorage.setItem('ih.' + key, value);
  } catch {}
}
function setTheme(theme) {
  document.documentElement.dataset.theme = theme === 'dark' ? 'dark' : 'light';
  localSet('theme', document.documentElement.dataset.theme);
  document
    .querySelector('meta[name="theme-color"]')
    ?.setAttribute('content', theme === 'dark' ? '#141c36' : '#ffffff');
}
setTheme(localGet('theme'));
function safeUrl(url) {
  try {
    const u = new URL(url, location.href);
    return ['http:', 'https:'].includes(u.protocol) ? esc(u.href) : '#';
  } catch {
    return '#';
  }
}
async function api(path, method = 'GET', body, onExpire = false) {
  if (window.previewApi) return window.previewApi(path, method, body);
  const isFile = body instanceof FormData;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), isFile ? 180000 : 65000);
  try {
    const res = await fetch('/api' + path, {
      method,
      credentials: 'same-origin',
      cache: 'no-store',
      signal: controller.signal,
      headers: body && !isFile ? { 'Content-Type': 'application/json' } : {},
      body: body ? (isFile ? body : JSON.stringify(body)) : undefined,
    });
    const d = await res.json().catch(() => ({ message: 'تعذّر الاتصال بالمنصة.' }));
    if (!res.ok) {
      if (res.status === 401 && onExpire)
        location.replace('index.html' + (/^#(post\/[a-f0-9]{24}|games|faculty|mass|elements|notes)$/.test(location.hash) ? location.hash : ''));
      throw Object.assign(new Error(d.message || 'تعذّر إكمال العملية.'), { status: res.status });
    }
    return d;
  } catch (err) {
    if (err.name === 'AbortError') throw Error('استغرق الاتصال وقتاً طويلاً. أعد المحاولة.');
    if (err instanceof TypeError) throw Error('تعذّر الاتصال. تحقق من الإنترنت وحاول مجدداً.');
    throw err;
  } finally {
    clearTimeout(timer);
  }
}
function notice(el, text, ok = false) {
  if (!el) return;
  el.textContent = text;
  el.hidden = !text;
  el.className = 'notice' + (ok ? ' ok' : '');
}
let toastTimer;
function toast(text) {
  const el = $('toast');
  if (!el) return;
  if ($('modal')?.open) $('modal').append(el);
  else document.body.append(el);
  el.textContent = text;
  el.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => (el.hidden = true), 3100);
}
function modal(title, body, wide = false) {
  const el = $('modal');
  if (el.contains($('toast'))) document.body.append($('toast'));
  el.classList.toggle('wide', wide);
  el.innerHTML = `<div class="modal-head"><h2 id="modalTitle">${esc(title)}</h2>${smallBtn('close', 'X', 'إغلاق')}</div>
    <div class="modal-body">${body}<div class="notice" role="alert" id="modalError" hidden></div></div>`;
  if (!el.open) el.showModal();
  el.scrollTop = 0;
  const focus = el.querySelector('[autofocus]');
  if (focus) focus.focus({ preventScroll: true });
}
function closeModal() {
  if ($('modal')?.open) $('modal').close();
}
function confirmAction(title, message, label, fn, danger = true) {
  modal(
    title,
    `<p class="muted">${esc(message)}</p><div class="row end"><button class="btn soft" data-act="close">إلغاء</button><button class="btn ${danger ? 'danger' : ''}" id="confirmAction">${esc(label)}</button></div>`
  );
  $('confirmAction').onclick = (e) =>
    attempt(e.currentTarget, async () => {
      await fn();
      closeModal();
    });
}
async function attempt(btn, fn) {
  if (btn?.disabled) return;
  if (btn) {
    btn.disabled = true;
    btn.setAttribute('aria-busy', 'true');
  }
  const errBox = $('modal')?.open ? $('modalError') : null;
  if (errBox) notice(errBox, '');
  try {
    await fn();
  } catch (e) {
    if (errBox?.isConnected && $('modal')?.open) {
      notice(errBox, e.message);
      errBox.scrollIntoView({ block: 'nearest' });
    } else toast(e.message);
  } finally {
    if (btn) {
      btn.disabled = false;
      btn.removeAttribute('aria-busy');
    }
  }
}
function initUI() {
  document.querySelectorAll('[data-brand]').forEach((el) => (el.innerHTML = brand()));
  document
    .querySelectorAll('[data-icon]')
    .forEach((el) => (el.innerHTML = icon(el.dataset.icon, Number(el.dataset.size) || 19)));
  const el = $('modal');
  if (el) {
    el.addEventListener('click', (e) => {
      if (e.target.closest('[data-act="close"]')) closeModal();
      if (e.target === el) {
        const rect = el.getBoundingClientRect();
        if (
          e.clientX < rect.left ||
          e.clientX > rect.right ||
          e.clientY < rect.top ||
          e.clientY > rect.bottom
        )
          closeModal();
      }
    });
    el.addEventListener('close', () => {
      if (el.open) return;
      if (el.contains($('toast'))) document.body.append($('toast'));
      el.innerHTML = '';
    });
  }
}
