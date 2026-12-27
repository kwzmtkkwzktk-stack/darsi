'use strict';
// Original, untimed self-checks. No marks are sent to the college.
const quiz = [
  [
    'ما عدد البروتونات في نواة ذرة الكربون؟',
    ['4', '6', '8', '12'],
    1,
    'العدد الذري للكربون هو 6، والعدد الذري يساوي عدد البروتونات في النواة.',
    'العدد الذري',
  ],
  [
    'ما نوع الرابطة بين ذرتي الهيدروجين في جزيء H₂؟',
    ['أيونية', 'فلزية', 'تساهمية غير قطبية', 'هيدروجينية'],
    2,
    'تتشابه الذرتان في السالبية الكهربائية، فتتقاسمان زوج الإلكترونات بالتساوي.',
    'الروابط الكيميائية',
  ],
  [
    'ما الشحنة الكلية لذرة فيها 11 بروتوناً و10 إلكترونات؟',
    ['+1', '−1', '0', '+2'],
    0,
    'شحنة البروتون موجبة وشحنة الإلكترون سالبة، لذا تبقى شحنة موجبة واحدة.',
    'شحنة الأيون',
  ],
  [
    'أيّ من هذه العناصر ينتمي إلى الغازات النبيلة؟',
    ['الأكسجين', 'الكلور', 'النيتروجين', 'النيون'],
    3,
    'يقع النيون في المجموعة 18، ويمتلئ غلافه الخارجي بثمانية إلكترونات.',
    'الجدول الدوري',
  ],
  [
    'ما عدد النيوترونات في ذرة الأكسجين ذات العدد الكتلي 16 والعدد الذري 8؟',
    ['16', '8', '24', '4'],
    1,
    'عدد النيوترونات يساوي العدد الكتلي ناقص العدد الذري، أي 16 − 8 = 8.',
    'النظائر',
  ],
  [
    'كم ذرة أكسجين في جزيئَين من ثاني أكسيد الكربون CO₂؟',
    ['2', '3', '4', '6'],
    2,
    'يضم كل جزيء ذرتين من الأكسجين، لذا يضم جزيئان أربع ذرات أكسجين.',
    'الصيغة الجزيئية',
  ],
  [
    'أيّ كمية تقاس بوحدة المول؟',
    ['كمية المادة', 'الكتلة', 'الحجم', 'الكثافة'],
    0,
    'المول هو وحدة قياس كمية المادة في النظام الدولي للوحدات.',
    'المول',
  ],
  [
    'ما الكتلة المولية التقريبية للماء H₂O بوحدة غرام لكل مول؟',
    ['16', '17', '20', '18'],
    3,
    'باعتبار الكتلة المولية للهيدروجين 1 وللأكسجين 16 تقريباً، يكون المجموع 2 × 1 + 16 = 18.',
    'الكتلة المولية',
  ],
];
let quizIndex = 0,
  answer = -1;
function quizCard() {
  const [question, options, correct, why] = quiz[quizIndex];
  const done = answer !== -1;
  return `<section class="card quiz" id="quiz">
   <div class="between"><div class="row"><span class="quiz-icon">${icon('Lightbulb', 20)}</span><h3>مراجعة سريعة</h3></div><small>سؤال ${quizIndex + 1} من ${quiz.length}</small></div>
   <p>${question}</p>
   <div class="answers">${options
     .map(
       (
         s,
         i
       ) => `<button class="selection ${done ? (i === correct ? 'right' : i === answer ? 'wrong' : '') : ''}" data-act="answer" data-id="${i}" ${done ? 'disabled' : ''}>
     <bdi>${s}</bdi>${icon(done && i === correct ? 'CircleCheck' : done && i === answer ? 'X' : 'Circle', 17)}</button>`
     )
     .join('')}</div>
   ${done ? `<div class="hint" role="status"><b>${answer === correct ? 'أحسنت!' : 'الإجابة الصحيحة هي ' + options[correct] + '.'}</b> ${why}</div><button class="link" data-act="nextQuiz">${quizIndex === quiz.length - 1 ? 'أعد المراجعة' : 'السؤال التالي'} ${icon('ArrowLeft', 17)}</button>` : ''}
   </section>`;
}
function updateQuiz() {
  if ($('quiz')) $('quiz').outerHTML = quizCard();
}
const types = { task: 'مهمة', exam: 'امتحان', grade: 'درجة', attendance: 'حضور' };
function tasks() {
  return state.planner.entries
    .filter((e) => ['task', 'exam'].includes(e.type))
    .sort((a, b) => Number(a.done) - Number(b.done) || a.date.localeCompare(b.date));
}
function taskRow(t, mini = false) {
  const today = baghdad().date;
  const due =
    t.date === today
      ? 'اليوم'
      : t.date === shiftDay(today, 1)
        ? 'غداً'
        : dateText(t.date, { day: 'numeric', month: 'short' });
  return `<div class="task row ${t.done ? 'complete' : ''}">
    <input type="checkbox" aria-label="إنجاز ${esc(t.title)}" data-task="${t._id}" ${t.done ? 'checked' : ''}>
    <button class="grow" data-act="editEntry" data-id="${t._id}"><b>${esc(t.title)}</b><small class="block ${t.date < today && !t.done ? 'danger-txt' : ''}">${types[t.type]} · ${due}</small></button>
    ${mini ? '' : smallBtn('removeEntry', 'Trash2', 'حذف', t._id, 'danger', 17)}</div>`;
}
function taskSummary() {
  const all = tasks(),
    done = all.filter((t) => t.done).length;
  return `<section class="card todo">
    <div class="between"><h3 class="row">${icon('ListChecks', 20)} مهامي وامتحاناتي</h3>${smallBtn('entry', 'Plus', 'إضافة مهمة', 'task', 'active', 19)}</div>
    ${
      all.length
        ? `<div class="between progress"><progress value="${done}" max="${all.length}" aria-label="المهام المنجزة"></progress><small>${done} من ${all.length}</small></div>
    ${all
      .slice(0, 3)
      .map((e) => taskRow(e, true))
      .join('')}
    <button class="link" data-act="go" data-id="planner">كل المهام ${icon('ArrowLeft', 16)}</button>`
        : '<p class="muted">أضف مهمة أو موعد امتحان لتتابعه من هنا.</p>'
    }
  </section>`;
}
function entryDialog(type, id = '', title = '') {
  const entry = state.planner.entries.find((e) => e._id === id);
  if (entry) type = entry.type;
  const task = type === 'task' || type === 'exam';
  modal(
    entry ? 'تعديل السجل' : 'إضافة ' + (task ? 'مهمة أو امتحان' : types[type]),
    `<form id="entry" class="form" data-id="${esc(id)}">
   ${task ? `<label class="field">النوع<select name="type"><option value="task">مهمة</option><option value="exam" ${type === 'exam' ? 'selected' : ''}>امتحان</option></select></label>` : `<input type="hidden" name="type" value="${type}">`}
   <label class="field">${task ? 'العنوان' : 'المادة'}<input name="title" autofocus required maxlength="140" placeholder="${task ? 'مثلاً مراجعة الكيمياء العضوية' : 'اكتب اسم المادة'}" value="${esc(entry?.title ?? title)}" ${task ? '' : 'list="courseTitles"'}></label>
   <datalist id="courseTitles">${courses.map(([c]) => '<option value="' + c + '"></option>').join('')}</datalist>
   <label class="field">التاريخ<input name="date" type="date" required value="${entry?.date || baghdad().date}"></label>
   ${type === 'grade' ? `<label class="field">الدرجة من 100<input type="number" name="value" required min="0" max="100" step="0.01" value="${entry?.value ?? ''}"></label>` : ''}
   ${type === 'attendance' ? `<label class="field">الحالة<select name="present"><option value="yes">حضور</option><option value="no" ${entry?.present === false ? 'selected' : ''}>غياب</option></select></label>` : ''}
   <button class="btn">${icon('Check', 18)} حفظ</button>
   <small>هذا السجل خاص بحسابك ولا يُرسل إلى الكلية.</small>
  </form>`
  );
}
async function entryForm(form) {
  const id = form.dataset.id,
    fd = new FormData(form);
  const data = {
    type: fd.get('type'),
    title: fd.get('title').trim(),
    date: fd.get('date'),
    value: Number(fd.get('value')),
    present: fd.get('present') === 'yes',
    done: state.planner.entries.find((t) => t._id === id)?.done || false,
  };
  if (!data.title) throw Error('اكتب عنواناً.');
  state.planner = await call('/campus/entries' + (id ? '/' + id : ''), id ? 'PATCH' : 'POST', data);
  if (state.page === 'planner') state.taskFilter = 'all';
  closeModal();
  render();
  toast('تم الحفظ في سجلك');
}
function plannerScreen() {
  const all = tasks(),
    filter = state.taskFilter;
  const selected = all.filter(
    (t) => filter === 'all' || (filter === 'done' ? t.done : filter === 'exam' ? t.type === 'exam' : !t.done)
  );
  return `${pageHead('مهامي وامتحاناتي', 'مواعيد شخصية تضيفها بنفسك.', `<button class="btn" data-act="entry" data-id="task">${icon('Plus', 18)} إضافة</button>`)}
   <div class="split"><section class="stack"><div class="filters">${[
     ['all', 'الكل'],
     ['todo', 'المتبقية'],
     ['exam', 'الامتحانات'],
     ['done', 'المنجزة'],
   ]
     .map(([k, v]) => chip('tasks', k, v, k === filter))
     .join('')}</div>
   <div class="card">${selected.map((t) => taskRow(t)).join('') || empty('CalendarPlus', 'لا توجد مواعيد هنا', 'أضف مهمة أو امتحاناً، واضغط على عنوانه لتعديله.')}</div></section>
   <aside class="stack">${quizCard()}${serviceCard()}</aside></div>`;
}
function recordScreen(type) {
  const grade = type === 'grade',
    list = state.planner.entries.filter((e) => e.type === type).sort((a, b) => b.date.localeCompare(a.date));
  const score = list.length
    ? (list.reduce((sum, e) => sum + (grade ? e.value : Number(e.present) * 100), 0) / list.length).toFixed(
        1
      ) + '%'
    : '—';
  return `${pageHead(grade ? 'درجاتي' : 'الحضور والغياب', 'سجل شخصي غير رسمي، يعتمد على البيانات التي تضيفها.', `<button class="btn" data-act="entry" data-id="${type}">${icon('Plus', 18)} إضافة</button>`)}
   <div class="split"><section class="card">
   <div class="between record-sum"><h3>${grade ? 'متوسط الدرجات' : 'نسبة الحضور'} <small>· ${list.length} سجلات</small></h3><strong dir="ltr">${score}</strong></div>
   ${list.map((e) => `<div class="task row"><button data-act="editEntry" class="grow" data-id="${e._id}"><b>${esc(e.title)}</b><small class="block">${dateText(e.date)}</small></button><b class="tag ${grade ? 'blue' : e.present ? 'jade' : 'rose'}">${grade ? e.value + ' من 100' : e.present ? 'حاضر' : 'غائب'}</b>${smallBtn('removeEntry', 'Trash2', 'حذف', e._id, 'danger', 17)}</div>`).join('') || empty(grade ? 'Award' : 'ClipboardCheck', 'لم تسجّل أي بيانات بعد', 'اضغط على إضافة لبدء سجلك الشخصي.')}
   </section><aside>${serviceCard()}</aside></div>`;
}
function bookCard(b) {
  const local = b.fileId && /^[a-f0-9]{24}$/i.test(b.fileId);
  return `<article class="card book">
    <div class="row">${glyph(b.fileName ? 'FileText' : 'BookOpen', 'blue', 22)}
     <div class="grow"><b>${esc(b.title)}</b>
      <small class="block">${esc(b.subject || 'عام')} · ${esc(b.stage || 'جميع المراحل')}</small></div>${saveButton('book:' + b._id)}</div>
    ${b.description ? `<p class="muted">${esc(b.description)}</p>` : ''}
    <div class="row">
     ${b.sample ? `<button class="btn sm soft" data-act="sampleBook" data-id="${b._id}">قراءة الملخص ${icon('BookOpen', 16)}</button>` : `<a class="btn sm soft" href="${safeUrl(b.url)}" target="_blank" rel="noopener noreferrer">فتح الملزمة ${icon('ArrowUpLeft', 16)}</a>`}
     ${local ? `<a class="btn sm line" href="/api/booklets/file/${b.fileId}?download=1" download>${icon('Download', 16)} تنزيل</a>` : ''}
    </div></article>`;
}
const norm = (s) =>
  String(s || '')
    .toLowerCase()
    .replace(/[أإآ]/g, 'ا')
    .replace(/[\u064B-\u065F\u0640]/g, '')
    .replace(/ة/g, 'ه')
    .trim();
function bookList() {
  const fields = state.books.filter((b) => {
    const search = norm([b.title, b.description, b.subject, b.stage].join(' '));
    return (
      (!state.onlySaved || state.planner.saved.includes('book:' + b._id)) &&
      (!state.bookSubject || state.bookSubject === b.subject) &&
      (norm(state.bookQuery) === 'عضويه'
        ? search.replaceAll('لاعضويه', '').includes('عضويه')
        : search.includes(norm(state.bookQuery)))
    );
  });
  if (state.bookError)
    return `<div class="card">${empty('CircleAlert', 'تعذّر فتح المكتبة', state.bookError, '<button class="btn" data-act="reloadBooks">إعادة المحاولة</button>')}</div>`;
  return fields.length
    ? `<div class="book-grid">${fields.map(bookCard).join('')}</div>`
    : `<div class="card">${empty('LibraryBig', state.onlySaved ? 'لا توجد ملازم محفوظة هنا' : state.books.length ? 'لا توجد نتائج مطابقة' : 'لم تُضف ملازم بعد', state.books.length ? 'جرّب مادة أو كلمة أخرى.' : 'ستظهر الملازم هنا عندما ترفعها الإدارة.', state.onlySaved || state.bookQuery || state.bookSubject ? '<button class="btn soft" data-act="resetBooks">عرض الكل</button>' : '')}</div>`;
}
function libraryScreen() {
  const names = Array.from(new Set(state.books.map((b) => b.subject).filter(Boolean)));
  return `${pageHead('مكتبة الملازم', 'افتح ملفات المواد واحفظ ما تحتاج إليه للرجوع إليه لاحقاً.', smallBtn('reloadBooks', 'RefreshCw', 'تحديث المكتبة'))}
    <div class="stack">
      <div class="book-tools">
       <label class="control">${icon('Search', 18)}<input type="search" id="bookQuery" aria-label="بحث في الملازم" placeholder="ابحث بالاسم أو المادة أو المرحلة…" value="${esc(state.bookQuery)}"></label>
       <select id="bookSubject" aria-label="المادة"><option value="">كل المواد</option>${names.map((n) => `<option ${n === state.bookSubject ? 'selected' : ''}>${esc(n)}</option>`).join('')}</select>
       <button class="btn ${state.onlySaved ? 'soft' : 'line'}" aria-pressed="${state.onlySaved}" data-act="bookmarks">${icon(state.onlySaved ? 'BookmarkCheck' : 'Bookmark', 18)} المحفوظات</button>
      </div>
      <div id="bookList">${bookList()}</div>
      <div class="split">${quizCard()}${serviceCard()}</div>
    </div>`;
}
async function loadBooks() {
  try {
    state.books = (await call('/booklets')).booklets;
    state.bookError = '';
  } catch (err) {
    state.bookError = err.message;
  }
}
function requestScreen() {
  return `${pageHead('الطلبات الإدارية', 'قدّم طلبك وتابع رد الإدارة من هنا.', smallBtn('reloadRequests', 'RefreshCw', 'تحديث الطلبات'))}
  <div class="split">
   <form id="adminRequestForm" class="card form"><h2>تقديم طلب جديد</h2>
    ${window.previewApi ? '<p class="hint">للمعاينة فقط. لن يُرسل الطلب إلى الإدارة.</p>' : ''}
    <label class="field">نوع الطلب<select id="requestCategory" name="category">${['طلب تأييد', 'طلب وثيقة', 'طلب هوية جامعية', 'اعتراض', 'طلب تأجيل أو استفسار', 'طلب آخر'].map((s) => '<option>' + s + '</option>').join('')}</select></label>
    <label class="field">عنوان الطلب<input id="requestTitle" name="title" required minlength="4" maxlength="140" placeholder="مثلاً طلب تأييد استمرارية"></label>
    <label class="field">التفاصيل<textarea id="requestDetails" name="details" rows="5" required minlength="10" maxlength="5000" placeholder="اكتب تفاصيل الطلب بوضوح"></textarea></label>
    <button class="btn">${icon('Send', 17)} ${window.previewApi ? 'تجربة الطلب' : 'إرسال الطلب'}</button>
   </form><section class="stack"><h2>طلباتي</h2><div class="stack" id="myRequests"></div></section>
  </div>`;
}
async function loadRequests() {
  const box = $('myRequests');
  if (!box) return;
  box.innerHTML = '<div class="loading">جارٍ تحميل الطلبات…</div>';
  try {
    const { requests } = await call('/admin-requests/mine');
    box.innerHTML =
      requests
        .map(
          (r) => `<article class="card stack">
      <div class="between"><b>${esc(r.title)}</b><span class="tag ${r.status === 'مكتمل' ? 'jade' : r.status === 'مرفوض' ? 'rose' : 'amber'}">${esc(r.status)}</span></div>
      <small>${esc(r.category)} · ${dateText(r.createdAt)}</small><p class="preserve">${esc(r.details)}</p>
      ${r.adminReply ? `<div class="hint preserve"><b class="block">رد الإدارة</b>${esc(r.adminReply)}</div>` : ''}
    </article>`
        )
        .join('') || `<div class="card">${empty('Inbox', 'لم تقدّم طلبات بعد')}</div>`;
  } catch (err) {
    box.textContent = err.message;
  }
}
async function requestForm(form) {
  const body = Object.fromEntries(new FormData(form));
  if (body.title.trim().length < 4 || body.details.trim().length < 10)
    throw Error('اكتب عنواناً من 4 أحرف وتفاصيل من 10 أحرف على الأقل.');
  const d = await call('/admin-requests', 'POST', body);
  form.reset();
  toast(d.message);
  await loadRequests();
}
