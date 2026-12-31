'use strict';
const panel = document.body.dataset.panel;
const statuses = ['قيد المراجعة', 'قيد الإنجاز', 'مكتمل', 'مرفوض'];
const panels = {
  overview: ['نظرة عامة', 'ChartColumn'],
  community: ['المجتمع', 'MessagesSquare'],
  booklets: ['الملازم', 'LibraryBig'],
  requests: ['الطلبات', 'FileText'],
};
const mod = '/community/posts';
let items = [],
  more = false,
  listVersion = 0;
function admin(url, method, body) {
  return api('/admin' + url, method, body).catch((err) => {
    if (err.status === 401 || err.status === 403) showLogin();
    throw err;
  });
}
function showLogin() {
  listVersion++;
  items = [];
  closeModal();
  $('manager').hidden = $('logout').hidden = $('boot').hidden = true;
  $('loginBox').hidden = false;
  $('code').value = '';
  if (panel === 'overview') return AdminOverview.clear();
  $('items').innerHTML = '';
  $('editor').innerHTML = '';
}
function pick(status) {
  return statuses.map((s) => `<option ${s === status ? 'selected' : ''}>${s}</option>`).join('');
}
function setupManager() {
  $('manager').hidden = $('logout').hidden = false;
  $('loginBox').hidden = $('boot').hidden = true;
  $('panels').innerHTML = Object.entries(panels)
    .map(
      ([id, [name, s]]) =>
        `<a href="admin-${id}.html" ${id === panel ? 'aria-current="page"' : ''} class="btn ${id === panel ? '' : 'line'}">${icon(s, 17)}${name}</a>`
    )
    .join('');
  if (panel === 'overview') return AdminOverview.show();
  $('listTitle').textContent = {
    booklets: 'الملازم المنشورة',
    requests: 'الطلبات الواردة',
    community: 'المنشورات',
  }[panel];
  $('term').value = '';
  $('filter').hidden = panel === 'booklets';
  $('filter').innerHTML =
    '<option value="all">الكل</option>' +
    (panel === 'requests'
      ? pick()
      : '<option value="reported">البلاغات</option><option value="news">الإعلانات</option>');
  if (panel === 'community')
    $('editor').innerHTML = `<form class="card form" id="announcement">
   <h2 class="row">${icon('Megaphone')} إعلان جديد</h2>
   <label class="field">نص الإعلان<textarea name="body" required minlength="3" maxlength="1500" rows="5" placeholder="اكتب ما تريد إبلاغ الطلبة به…"></textarea></label>
   <p class="muted">سيظهر الإعلان باسم إدارة المنصة في المجتمع والإشعارات.</p>
   <button class="btn" type="submit">${icon('Send', 18)} نشر الإعلان</button></form>
   <div class="hint">اختر «البلاغات» لمراجعة المنشورات المبلَّغ عنها وتعليقاتها. يمكنك حذف المحتوى أو إغلاق البلاغ.</div>`;
  if (panel === 'booklets')
    $('editor').innerHTML = `<form class="card form" id="addForm">
   <h2>إضافة ملزمة</h2>
   <label class="field">اسم الملزمة<input id="title" name="title" required minlength="2" maxlength="180" placeholder="مثلاً الكيمياء العضوية"></label>
   <div class="sub-fields"><label class="field">المادة<input id="subject" name="subject" maxlength="120"></label><label class="field">المرحلة<input id="stage" name="stage" maxlength="120"></label></div>
   <label class="field">ملف الملزمة<input id="file" name="file" type="file" accept=".doc,.docx,.pdf,application/pdf,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document"><small>يُسمح بملف PDF أو Word حتى 30 ميغابايت.</small></label>
   <label class="field">أو رابط الملزمة<input id="url" type="url" name="url" dir="ltr" placeholder="https://…"></label>
   <label class="field">وصف مختصر<textarea name="description" id="description" rows="3" maxlength="1000"></textarea></label>
   <button class="btn" type="submit" id="saveBtn">${icon('Upload', 17)} نشر الملزمة</button></form>`;
  load();
}
function requestCard(r) {
  return `<form class="card form" data-update="${esc(r._id)}">
    <div class="between wrap"><h3>${esc(r.title)}</h3><span class="tag ${r.status === 'مكتمل' ? 'jade' : 'blue'}">${esc(r.status)}</span></div>
    <small>${esc(r.category)} · ${dateText(r.createdAt)}</small>
    <div><b>${esc(r.requesterName)}</b><small style="display:block"><bdi>${esc(r.requesterEmail)}</bdi></small></div>
    <p>${esc(r.details)}</p>
    <label class="field">حالة الطلب<select name="status">${pick(r.status)}</select></label>
    <label class="field">رد الإدارة<textarea rows="2" name="adminReply" maxlength="3000" placeholder="رد اختياري يظهر لصاحب الطلب">${esc(r.adminReply)}</textarea></label>
    <button type="submit" class="btn soft">حفظ التحديث</button></form>`;
}
function bookletCard(b) {
  return `<article class="card stack"><div class="row">${glyph('BookOpen', 'blue')}<div class="grow"><b>${esc(b.title)}</b><small style="display:block">${esc(b.subject || 'عام')} · ${esc(b.stage || 'كل المراحل')}</small></div>
    ${smallBtn('deleteBook', 'Trash2', 'حذف الملزمة', b._id, 'danger')}</div>
    ${b.description ? '<p>' + esc(b.description) + '</p>' : ''}
    <div class="between wrap"><small>${esc(b.fileName || 'رابط خارجي')}</small>
    <a class="link" target="_blank" rel="noopener noreferrer" href="${safeUrl(b.url)}">فتح الملزمة ${icon('ArrowUpLeft', 16)}</a></div></article>`;
}
function communityCard(p) {
  return `<article class="card stack">
    <div class="between wrap"><b>${esc(p.name)}</b>
     ${p.reportCount ? `<span class="tag rose">${icon('Flag', 13)} عدد البلاغات ${p.reportCount}</span>` : ''}
     <small>${when(p.createdAt)}</small></div>
    ${p.body ? `<p>${esc(p.body)}</p>` : ''}
    ${postPhotos.thumbnail(p, true)}
    ${p.options.map((s, i) => `<div class="between"><span>${esc(s)}</span><span class="tag">${p.totals[i]}</span></div>`).join('')}
    ${
      p.comments.length
        ? `<details ${p.reportCount ? 'open' : ''}><summary>التعليقات (${p.comments.length})</summary>
      ${p.comments.map((c) => `<div class="row comment"><div class="grow"><b>${esc(c.name)}</b><p>${esc(c.body)}</p></div>${smallBtn('deleteComment', 'Trash2', 'حذف التعليق', p._id + '/comments/' + c._id, 'danger', 16)}</div>`).join('')}</details>`
        : ''
    }
    <div class="between wrap"><button data-act="deletePost" data-id="${p._id}" class="btn sm line danger-txt">${icon('Trash2', 16)} حذف المنشور</button>
     ${p.reportCount ? `<button data-act="resolve" data-id="${p._id}" class="btn sm soft">إغلاق البلاغات</button>` : ''}</div></article>`;
}
function showItems() {
  const q = $('term').value.trim().toLowerCase();
  const list = items.filter(
    (r) =>
      (panel !== 'requests' || $('filter').value === 'all' || $('filter').value === r.status) &&
      [
        r.body,
        r.name,
        r.title,
        r.subject,
        r.category,
        r.requesterName,
        r.requesterEmail,
        r.details,
        r.description,
      ].some((t) =>
        String(t || '')
          .toLowerCase()
          .includes(q)
      )
  );
  const renderItem = { community: communityCard, booklets: bookletCard, requests: requestCard }[panel];
  $('items').innerHTML =
    (list.map(renderItem).join('') ||
      '<div class="card">' + empty('Inbox', 'لا توجد عناصر هنا حالياً') + '</div>') +
    (more ? '<button data-act="more" class="btn line">عرض المزيد</button>' : '');
}
async function load(append = false) {
  const seq = ++listVersion;
  if (!append) $('items').innerHTML = '<div class="loading">جارٍ التحميل…</div>';
  try {
    const qs = new URLSearchParams({ kind: $('filter').value });
    if (append && items.length) qs.set('before', items.at(-1)._id);
    const data = await admin(panel === 'community' ? mod + '?' + qs : '/' + panel);
    if (seq !== listVersion) return;
    const rows = data.posts || data.booklets || data.requests;
    items = append ? [...items, ...rows] : rows;
    more = !!data.more;
    showItems();
  } catch (e) {
    $('items').textContent = e.message;
  }
}
$('loginForm').onsubmit = async (e) => {
  e.preventDefault();
  notice($('loginMsg'), '');
  $('loginBtn').disabled = true;
  try {
    await admin('/panel-login', 'POST', { code: $('code').value });
    $('code').value = '';
    setupManager();
  } catch (err) {
    notice($('loginMsg'), err.message);
  } finally {
    $('loginBtn').disabled = false;
  }
};
if (panel !== 'overview') {
  $('manager').addEventListener('submit', (e) => {
    e.preventDefault();
    const f = e.target,
      fd = new FormData(f);
    attempt(f.querySelector('[type=submit]'), async () => {
      if (f.dataset.update) {
        const d = await admin('/requests/' + f.dataset.update, 'PATCH', Object.fromEntries(fd));
        items = items.map((r) => (r._id === f.dataset.update ? d.request : r));
        if ($('filter').value !== 'all' && $('filter').value !== d.request.status) f.remove();
        else f.outerHTML = requestCard(d.request);
        toast('تم تحديث الطلب');
        return;
      }
      if (f.id === 'announcement') {
        await admin(mod, 'POST', { body: fd.get('body') });
        $('filter').value = 'all';
      } else {
        if (!$('file').files.length && !$('url').value.trim()) throw Error('اختر ملفاً أو أدخل رابطاً.');
        if ($('file').files[0]?.size > 30 * 1024 * 1024) throw Error('حجم الملف يتجاوز 30 ميغابايت.');
        await admin('/booklets', 'POST', fd);
      }
      f.reset();
      $('term').value = '';
      toast('تم النشر');
      await load();
    });
  });
  $('items').onclick = (e) => {
    const btn = e.target.closest('button[data-act]');
    if (!btn) return;
    const { act, id } = btn.dataset;
    if (act === 'more') return attempt(btn, () => load(true));
    if (act === 'resolve')
      return attempt(btn, async () => {
        await admin(mod + '/' + id + '/resolve', 'PUT', {});
        await load();
        toast('أُغلقت البلاغات');
      });
    const title = { deleteComment: 'التعليق', deletePost: 'المنشور وتعليقاته', deleteBook: 'الملزمة' }[act];
    if (title)
      confirmAction('تأكيد الحذف', 'هل تريد حذف ' + title + ' نهائياً؟', 'حذف', async () => {
        await admin((act === 'deleteBook' ? '/booklets' : mod) + '/' + id, 'DELETE');
        await load();
        toast('تم الحذف');
      });
  };
  $('filter').onchange = () => (panel === 'community' ? load() : showItems());
  $('term').oninput = showItems;
  $('reload').onclick = () => load();
}
$('logout').onclick = () =>
  attempt($('logout'), async () => {
    await admin('/panel-logout', 'POST');
    showLogin();
    localSet('admin-signout', String(Date.now()));
  });
window.addEventListener('storage', (e) => {
  if (e.key === 'ih.admin-signout') showLogin();
});
window.addEventListener('pageshow', (e) => {
  if (e.persisted) location.reload();
});
initUI();
admin('/panel-session')
  .then(setupManager)
  .catch((e) => {
    showLogin();
    if (e.status !== 401) notice($('loginMsg'), e.message);
  });
