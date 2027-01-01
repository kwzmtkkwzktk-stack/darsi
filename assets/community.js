'use strict';
const kinds = {
  discussion: ['نقاش', 'MessagesSquare', 'jade'],
  question: ['سؤال', 'MessageCircleQuestion', 'blue'],
  poll: ['استطلاع', 'ChartColumn', 'lilac'],
  news: ['إعلان', 'Megaphone', 'amber'],
};
const filters = {
  all: 'الكل',
  question: 'أسئلة',
  discussion: 'نقاشات',
  poll: 'استطلاعات',
  news: 'إعلانات',
  mine: 'منشوراتي',
  saved: 'المحفوظة',
};
function composer() {
  return `<div class="card composer">
   <button class="compose-text" data-act="compose" data-id="discussion">${avatar(state.user.fullName, 'self')}<span>شارك فكرة أو سؤالاً مع زملائك…</span></button>
   <div class="compose-buttons"><button type="button" data-act="photo" aria-label="نشر صورة" title="نشر صورة">${postPhotos.picture}<span>صورة</span></button>${['question', 'poll'].map((k) => `<button data-act="compose" data-id="${k}" aria-label="إنشاء ${kinds[k][0]}">${icon(kinds[k][1], 19)}<span>${kinds[k][0]}</span></button>`).join('')}</div>
  </div>`;
}
function composeDialog(type = 'discussion', subject = '', pickImage = false) {
  const tab = (k) =>
    `<button type="button" data-act="kind" data-id="${k}">${icon(kinds[k][1], 17)} ${kinds[k][0]}</button>`;
  modal(
    'منشور جديد',
    `<form id="compose" class="form">
   <div class="row">${avatar(state.user.fullName, 'self')}<div><b>${esc(state.user.fullName)}</b><small class="block">يظهر باسمك لجميع أعضاء المنصة</small></div></div>
   <div class="segment" id="postKinds">${['discussion', 'question', 'poll'].map(tab).join('')}</div>
   <input type="hidden" name="kind">
   <label class="field"><span class="sr">نص المنشور</span><textarea name="body" autofocus required minlength="3" maxlength="1500" rows="4"></textarea></label>
   ${postPhotos.chooser}
   <div id="options" class="stack">${[1, 2, 3, 4].map((i) => `<input type="text" name="option" maxlength="100" aria-label="الخيار ${i}" placeholder="الخيار ${i}${i > 2 ? ' (اختياري)' : ''}">`).join('')}</div>
   <label class="field">المادة<select name="subject"><option value="">عام</option>${courses.map(([c]) => `<option ${c === subject ? 'selected' : ''}>${c}</option>`).join('')}</select></label>
   <button class="btn" type="submit">${icon('Send', 18)} نشر في المجتمع</button></form>`,
    true
  );
  selectKind(type);
  postPhotos.prepare($('compose'), pickImage);
}
function selectKind(type) {
  const form = $('compose');
  form.elements.kind.value = type;
  form.elements.body.placeholder =
    type === 'poll'
      ? 'ما السؤال الذي تودّ التصويت عليه؟'
      : type === 'question'
        ? 'ما سؤالك؟ اذكر التفاصيل التي تساعد زملاءك على الإجابة.'
        : 'بمَ تودّ أن تشارك زملاءك؟';
  form.querySelectorAll('[data-act=kind]').forEach((btn) => {
    btn.classList.toggle('on', type === btn.dataset.id);
    btn.setAttribute('aria-pressed', type === btn.dataset.id);
  });
  postPhotos.update(form);
  $('options').hidden = type !== 'poll';
  form.querySelectorAll('[name=option]').forEach((input, i) => {
    input.required = i < 2 && type === 'poll';
    input.disabled = type !== 'poll';
  });
}
function pollView(p) {
  const total = p.totals.reduce((sum, n) => sum + n, 0);
  return `<div class="poll">${p.options
    .map((option, i) => {
      const percent = total ? Math.round((p.totals[i] * 100) / total) : 0;
      const selected = p.choice === i;
      return `<button class="choice ${selected ? 'picked' : ''}" data-act="vote" data-id="${p._id}" data-index="${i}" aria-pressed="${selected}" style="--percent:${p.choice < 0 ? 0 : percent}%">
      ${icon(selected ? 'CircleCheck' : 'Circle', 18)}<span class="grow" dir="auto">${esc(option)}</span>
      ${p.choice < 0 ? '' : `<b dir="ltr">${percent}%</b>`}</button>`;
    })
    .join('')}
  <small>${total} ${total >= 3 && total <= 10 ? 'أصوات' : 'صوت'} · ${p.choice < 0 ? 'صوّت لعرض النتائج' : 'يمكنك تغيير صوتك'}</small></div>`;
}
function saveButton(key) {
  const saved = state.planner.saved.includes(key);
  return smallBtn(
    'save',
    saved ? 'BookmarkCheck' : 'Bookmark',
    saved ? 'إزالة من المحفوظات' : 'حفظ',
    key,
    saved ? 'active' : ''
  );
}
function postCard(p, detail = false) {
  const [label, symbol, tone] = kinds[p.kind];
  return `<article class="card post ${detail ? 'detail' : ''}" data-post="${p._id}">
   <div class="post-top">
    ${p.kind === 'news' ? glyph('Megaphone', 'amber') : avatar(p.name, p.mine ? 'self' : '')}
    <div class="byline grow">
     <b>${esc(p.name)} ${p.kind === 'news' ? icon('BadgeCheck', 16) : ''}</b>
     <small>${when(p.createdAt)}${p.subject ? ' · ' + esc(p.subject) : ''}</small>
    </div>
    <span class="tag ${tone}">${icon(symbol, 14)} ${label}</span>
    ${smallBtn('postMenu', 'Ellipsis', 'خيارات المنشور', p._id)}
   </div>
   ${p.body ? `<p class="post-body ${detail ? '' : 'limit'}" dir="auto">${esc(p.body)}</p>` : ''}
   ${!detail && (p.body.length > 210 || p.body.split('\n').length > 4) ? `<button class="link" data-act="post" data-id="${p._id}">قراءة المزيد</button>` : ''}
   ${postPhotos.thumbnail(p)}
   ${p.kind === 'poll' ? pollView(p) : ''}
   <div class="post-foot">
    <button class="react ${p.liked ? 'liked' : ''}" aria-pressed="${p.liked}" data-act="like" data-id="${p._id}">${icon('Heart', 19, p.liked)} <span>${p.likeCount || ''} إعجاب</span></button>
    <button class="react" data-act="${detail ? 'replyFocus' : 'post'}" data-id="${p._id}">${icon('MessageCircle', 19)} <span>${p.comments.length || ''} ${p.comments.length >= 3 && p.comments.length <= 10 ? 'تعليقات' : 'تعليق'}</span></button>
    ${saveButton('post:' + p._id)}
   </div>
  </article>`;
}
let detailPost = null;
function postDialog(p) {
  detailPost = p;
  const replies = p.comments
    .map(
      (c) => `<div class="comment row">
    ${avatar(c.name, c.mine ? 'self' : '')}<div class="grow"><div class="row wrap"><b>${esc(c.name)}</b><small>${when(c.createdAt)}</small></div>
    <p dir="auto">${esc(c.body)}</p>
    ${c.mine || window.previewApi?'':`<button class="link" data-act="blockAuthor" data-id="${p._id}" data-comment="${c._id}">حظر المعلّق</button> · <button class="link" data-act="safetyReport" data-id="${p._id}" data-comment="${c._id}">إبلاغ عن التعليق أو الحساب</button>`}
    ${p.kind === 'question' ? `<button class="link make-card" data-act="replyCard" data-id="${c._id}">${icon('Layers', 15)} حفظ كبطاقة مراجعة</button>` : ''}
    </div>
    ${c.mine ? smallBtn('removeReply', 'Trash2', 'حذف التعليق', c._id, 'danger', 16) : ''}
  </div>`
    )
    .join('');
  modal(
    'تفاصيل المنشور',
    `<div id="postDetail">${postCard(p, true)}</div><div id="replies"><h3>التعليقات (${p.comments.length})</h3>
  ${replies || '<p class="muted">كن أول من يعلّق على المنشور.</p>'}</div>
  <form class="row reply-bar" id="reply" data-id="${p._id}"><input name="reply" required maxlength="600" aria-label="تعليقك" placeholder="اكتب تعليقاً…" autocomplete="off"><button class="btn" aria-label="إرسال التعليق">${icon('Send', 18)}</button></form>`,
    true
  );
}
function postMenu(p) {
  modal(
    'خيارات المنشور',
    `<div class="stack">
    <button class="selection" data-act="saveMenu" data-id="post:${p._id}">${state.planner.saved.includes('post:' + p._id) ? 'إزالة من المحفوظات' : 'حفظ المنشور'}${icon('Bookmark')}</button>
    ${!p.mine && !window.previewApi ? `<button class="selection" data-act="safetyReport" data-id="${p._id}">إبلاغ عن المحتوى أو الحساب</button>${p.kind==='news'?'':'<button class="selection" data-act="blockAuthor" data-id="'+p._id+'">حظر صاحب المنشور</button>'}` : ''}
    ${window.previewApi ? '' : `<button class="selection" data-act="copyPost" data-id="${p._id}">نسخ رابط المنشور${icon('ExternalLink')}</button>`}
    ${
      p.mine
        ? `<button class="selection danger-txt" data-act="removePost" data-id="${p._id}">حذف المنشور${icon('Trash2')}</button>`
        : `<button class="selection" data-act="report" data-id="${p._id}" ${p.reported ? 'disabled' : ''}>${p.reported ? 'أُرسل بلاغك للإدارة' : 'إبلاغ الإدارة عن المنشور أو تعليقاته'}${icon('Flag')}</button>`
    }
   </div>`
  );
}
async function copyPostLink(id) {
  const url = new URL('index.html', location.href);
  url.hash = 'post/' + id;
  try {
    await navigator.clipboard.writeText(url.href);
    closeModal();
    toast('تم نسخ الرابط. يفتح بعد تسجيل الدخول.');
  } catch {
    modal(
      'رابط المنشور',
      `<p class="muted">انسخ الرابط لمشاركته مع زملائك. يفتح بعد تسجيل الدخول.</p>
      <input readonly dir="ltr" id="postLink" aria-label="رابط المنشور" value="${esc(url.href)}">`
    );
    $('postLink').select();
  }
}
function replacePost(p) {
  const i = state.posts.findIndex((row) => row._id === p._id);
  if (i >= 0) state.posts[i] = p;
  if (detailPost?._id === p._id) detailPost = p;
  document.querySelectorAll('[data-post]').forEach((el) => {
    if (el.dataset.post === p._id) el.outerHTML = postCard(p, el.classList.contains('detail'));
  });
}
async function openPost(id) {
  const d = await call('/campus/posts/' + id);
  replacePost(d.post);
  postDialog(d.post);
}
async function reactPost(act, id, index) {
  const p = detailPost?._id === id ? detailPost : state.posts.find((x) => x._id === id);
  const { post } = await call(
    '/campus/posts/' + id + '/' + act,
    'PUT',
    act === 'like' ? { active: !p.liked } : { index: Number(index) }
  );
  replacePost(post);
}
function feedHtml(home = false) {
  if (state.feedError)
    return `<div class="card">${empty('CircleAlert', 'تعذّر عرض المنشورات', state.feedError, '<button class="btn soft" data-act="reloadFeed">إعادة المحاولة</button>')}</div>`;
  if (state.loadingFeed) return '<div class="loading">جارٍ تحميل المنشورات…</div>';
  if (!state.posts.length)
    return home
      ? ''
      : `<div class="card">${empty('MessagesSquare', 'لا توجد منشورات هنا بعد', state.filter === 'saved' ? 'اضغط على رمز الحفظ بجانب أي منشور لتجده هنا.' : 'جرّب تصنيفاً آخر أو شارك أول منشور.')}</div>`;
  const shown = home ? state.posts.slice(0, 2) : state.posts;
  return (
    shown.map((p) => postCard(p)).join('') +
    (!home && state.more ? '<button class="btn line" data-act="morePosts">عرض المزيد</button>' : '')
  );
}
function feedScreen() {
  return `${pageHead('مجتمع القسم', 'اطرح سؤالًا أو شارك صورة أو استطلاعًا مع زملائك.', smallBtn('reloadFeed', 'RefreshCw', 'تحديث المنشورات'))}
   <div class="split">
    <section class="stack">
      ${composer()}
      <div class="filters">${Object.entries(filters)
        .map(([k, label]) => chip('filter', k, label, state.filter === k))
        .join('')}</div>
      <button class="btn soft" id="newItems" data-act="reloadFeed" hidden>منشورات جديدة · عرض</button>
      <div id="feed" class="stack">${feedHtml()}</div>
    </section>
    <aside class="stack">${taskSummary()}${quizCard()}${serviceCard()}</aside>
   </div>`;
}
let feedSeq = 0;
async function refreshFeed(append = false, show = true) {
  const seq = ++feedSeq;
  if (!append) {
    state.loadingFeed = true;
    state.feedError = '';
  }
  const q = new URLSearchParams({ kind: state.filter });
  if (append && state.posts.length) q.set('before', state.posts.at(-1)._id);
  if (show && !append && $('feed')) $('feed').innerHTML = feedHtml();
  try {
    const d = await call('/campus/posts?' + q);
    if (seq !== feedSeq) return;
    state.posts = append ? state.posts.concat(d.posts) : d.posts;
    state.more = d.more;
    if (state.filter === 'all') state.latest = state.posts[0]?._id || null;
  } catch (e) {
    if (append) throw e;
    state.feedError = e.message;
  } finally {
    if (seq === feedSeq) {
      state.loadingFeed = false;
      if (show) render();
    }
  }
}
function agreeCommunity(){
 if(window.previewApi)return;
 const key='communityTerms3:'+state.user.id;
 if(localStorage.getItem(key)==='yes')return;
 if(!confirm('قبل النشر، أوافق على شروط الاستخدام وحظر التنمر والاستغلال والمحتوى المسيء ونشر بيانات الآخرين. أستطيع قراءة الشروط من حسابي أو أسفل الصفحة.'))throw Error('لم يتم النشر.');
 localStorage.setItem(key,'yes');
}
async function postForm(form) {
  agreeCommunity();
  const fd = new FormData(form),
    body = fd.get('body').trim();
  const options = fd
    .getAll('option')
    .map((v) => v.trim())
    .filter(Boolean);
  const image = postPhotos.read(form);
  if (body.length < 3 && (!image || fd.get('kind') === 'poll')) throw Error('اكتب ثلاثة أحرف على الأقل.');
  if (fd.get('kind') === 'poll' && (options.length < 2 || new Set(options).size !== options.length))
    throw Error('أضف خيارين مختلفين على الأقل من دون تكرار.');
  const payload = { body, kind: fd.get('kind'), subject: fd.get('subject'), options };
  if (image) {
    const data = new FormData();
    data.set('kind', payload.kind);
    data.set('body', body);
    data.set('subject', payload.subject);
    for (const option of options) data.append('options', option);
    data.set('image', image, 'post.' + image.type.split('/')[1]);
    const submit = form.querySelector('[type=submit]'),
      caption = submit.innerHTML;
    submit.textContent = 'جارٍ رفع الصورة…';
    const fields = [...form.elements].filter((el) => !el.disabled);
    fields.forEach((el) => (el.disabled = true));
    try {
      await call('/campus/posts', 'POST', data);
    } finally {
      fields.forEach((el) => (el.disabled = false));
      submit.innerHTML = caption;
    }
  } else await call('/campus/posts', 'POST', payload);
  if (form.isConnected) closeModal();
  state.filter = 'all';
  if (state.page === 'home' || state.page === 'community') await refreshFeed();
  else go('community');
  window.scrollTo(0, 0);
  toast('تم نشر مشاركتك');
}
async function replyForm(form) {
  agreeCommunity();
  const body = form.elements.reply.value.trim();
  if (!body) throw Error('اكتب تعليقاً قبل الإرسال.');
  const { post } = await call('/campus/posts/' + form.dataset.id + '/comments', 'POST', { body });
  replacePost(post);
  if (form.isConnected) {
    postDialog(post);
    $('modal').scrollTop = $('modal').scrollHeight;
  }
}

