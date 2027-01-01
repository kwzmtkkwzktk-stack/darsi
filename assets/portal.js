'use strict';
const call = (path, method, body) => api(path, method, body, true);
const state = {
  weekAhead: false,
  user: null,
  page: 'home',
  day: 0,
  planner: { entries: [], group: 0, saved: [], seen: null },
  posts: [],
  filter: 'all',
  latest: null,
  loadingFeed: true,
  feedError: '',
  more: false,
  activity: [],
  activityError: '',
  books: [],
  bookQuery: '',
  bookSubject: '',
  onlySaved: false,
  taskFilter: 'all',
};
const screens = {
  home: ['الرئيسية', 'House', homeScreen],
  community: ['المجتمع', 'UsersRound', feedScreen],
  schedule: ['الجدول', 'CalendarDays', scheduleScreen],
  library: ['المكتبة', 'LibraryBig', libraryScreen],
  faculty: ['الدكاترة', 'GraduationCap', () => Faculty.screen()],
  games: ['الألعاب', 'CampusPad', () => Arena.screen()],
  elements: ['الجدول الدوري', 'Atom', () => StudentDesk.elements()],
  mass: ['حاسبة الكتلة المولية', 'Calculator', () => StudentDesk.mass()],
  notes: ['دفتر ملاحظاتي', 'NotebookPen', () => StudentDesk.notes()],
  more: ['المزيد', 'Grid2X2', moreScreen],
  planner: ['المهام والامتحانات', 'ListChecks', plannerScreen],
  courses: ['المواد الدراسية', 'BookOpen', courseScreen],
  requests: ['الطلبات الإدارية', 'FileText', requestScreen],
  grade: ['درجاتي', 'Award', () => recordScreen('grade')],
  attendance: ['الحضور والغياب', 'ClipboardCheck', () => recordScreen('attendance')],
};
const mainNav = ['home', 'community', 'games', 'faculty', 'schedule', 'library', 'more'];
const routeAliases = {
  dashboard: 'home',
  exams: 'planner',
  grades: 'grade',
  booklets: 'library',
  announcements: 'community',
  settings: 'more',
  assistant: 'more',
};
function pageHead(title, subtitle, action = '') {
  return `<div class="page-head between"><div><h1>${title}</h1><p class="muted">${subtitle}</p></div>${action}</div>`;
}
function chip(action, id, label, on) {
  return `<button class="chip ${on ? 'on' : ''}" data-act="${action}" data-id="${id}" aria-pressed="${on}">${esc(label)}</button>`;
}
function sectionTitle(title, symbol, label, route) {
  return `<div class="section-title between"><h2 class="row">${icon(symbol, 21)}${title}</h2><button class="link" data-act="go" data-id="${route}">${label}${icon('ArrowLeft', 16)}</button></div>`;
}
function hero() {
  const next = nextClass();
  const first = state.user.fullName.trim().split(' ')[0];
  return `<section class="day-cover"><div class="day-copy">
  <div class="day-date">${icon('CalendarDays', 16)} ${dateText(Date.now(), { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}</div>
  <h1>أهلًا، <bdi>${esc(first.length > 16 ? 'بك' : first)}</bdi><svg width="31" height="31" viewBox="0 0 36 36" fill="#ffd397" aria-hidden="true"><path d="M15 3Q16 18 30 19Q16 20 15 35Q14 20 1 19Q14 18 15 3M29 0Q29 6 35 7Q29 8 29 14Q28 8 22 7Q28 6 29 0"/></svg></h1>
  <p>محاضرتك القادمة <strong>${esc(next.subject)}</strong> <span class="when-next">${next.relative} ${range(next)}</span></p>
  <div class="day-actions">
    <button class="btn" data-act="nextClass">${icon('CalendarDays', 17)} عرض الجدول</button>
    <button class="btn" data-act="watchIntro">${icon('CirclePlay', 19)} فيلم القسم</button>
    <button class="btn" data-act="molecules">${icon('Atom', 19)} مختبر الجزيئات</button>
    <button class="btn" data-act="biology">${icon('Microscope', 19)} مختبر الأحياء</button>
    <button class="btn" data-act="hand">${icon('Hand', 19)} اليد <span>${icon('Camera', 16)} تتبّع بالكاميرا</span></button>
    <button class="btn" data-act="experiments">${icon('FlaskConical', 19)} التجارب</button>
    <button class="btn" data-act="shield">${icon('Target', 19)} درع المختبر 3D</button>
  </div></div></section>`;
}
function homeScreen() {
  const day = !state.weekAhead && state.day === baghdad().day ? 'اليوم' : days[state.day];
  return `<section id="welcome">${hero()}</section>
  ${StudentDesk.shortcuts()}
  ${studyTools()}
  <div class="split home-grid">
    <section class="stack home-social">
      ${sectionTitle('مجتمع القسم', 'MessagesSquare', 'عرض الكل', 'community')}
      ${composer()}
      <button class="btn soft" id="newItems" data-act="reloadFeed" hidden>منشورات جديدة · عرض</button>
      ${state.posts.length || state.loadingFeed || state.feedError ? `<div id="feed" class="stack">${feedHtml(true)}</div>` : ''}
      ${quizCard()}
    </section>
    <aside class="stack home-day">
      ${sectionTitle('محاضرات ' + day, 'CalendarDays', 'الجدول الكامل', 'schedule')}
      ${scheduleCard()}
      ${taskSummary()}
      ${serviceCard()}
    </aside>
  </div>`;
}
function serviceCard() {
  return `<section class="card shortcuts"><h3>وصول سريع</h3>
    ${[
      ['courses', 'BookOpen', 'موادي'],
      ['requests', 'FileText', 'الطلبات الإدارية'],
      ['assistant', 'Sparkles', 'مساعد الدراسة'],
    ]
      .map(
        ([id, s, label]) =>
          `<button class="row" data-act="${id === 'assistant' ? 'assistant' : 'go'}" data-id="${id}">${icon(s, 19)}<span class="grow">${label}</span>${icon('ChevronLeft', 16)}</button>`
      )
      .join('')}</section>`;
}
function moreScreen() {
  const list = [
    'games', 'elements', 'mass', 'notes',
    'planner',
    'courses',
    'requests',
    'grade',
    'attendance',
    'news',
    'saved',
    'assistant',
    'lab',
    'practice',
    'cards',
    'timer',
    'molecules',
    'biology',
    'hand',
    'experiments',
    'shield',
    'watchIntro',
    'profile',
  ];
  const other = {
    ...studyLabels,
    news: ['الإعلانات', 'Megaphone'],
    saved: ['المنشورات المحفوظة', 'Bookmark'],
    assistant: ['مساعد الدراسة', 'Sparkles'],
    lab: ['مجموعتي المختبرية', 'FlaskConical'],
    profile: ['حسابي والإعدادات', 'Settings'],
  };
  return `${pageHead('كل الخدمات', 'الأدوات الدراسية وخدمات الطلبة وإعدادات حسابك.')}
   <div class="tile-grid">${list
     .map((id, i) => {
       const [title, ico] = other[id] || screens[id];
       return `<button data-act="${other[id] ? id : 'go'}" data-id="${id}" class="card service">${glyph(ico, ['jade', 'blue', 'lilac', 'amber'][i % 4])}<b class="grow">${title}</b>${icon('ChevronLeft', 17)}</button>`;
     })
     .join('')}</div>`;
}
function profile() {
  const dark = document.documentElement.dataset.theme === 'dark';
  modal(
    'حسابي والإعدادات',
    `<div class="row">${avatar(state.user.fullName, 'self')}
   <div class="grow"><b>${esc(state.user.fullName)}</b><small class="block"><bdi>${esc(state.user.email)}</bdi></small></div>
   <span class="tag jade">${state.user.accountType === 'teacher' ? 'تدريسي' : 'طالب'}</span></div>
   <p class="muted">قسم الكيمياء · المرحلة الأولى · الدراسة المسائية</p>
   <button class="selection" data-act="theme">${icon(dark ? 'Sun' : 'Moon')}<span class="grow">${dark ? 'الوضع الفاتح' : 'الوضع الليلي'}</span>${icon('ChevronLeft', 17)}</button>
   <button class="selection" data-act="lab">${icon('FlaskConical')}<span class="grow">المجموعة المختبرية</span><small>${groups[state.planner.group]}</small></button>
   <button class="selection" data-act="saved">${icon('Bookmark')}<span class="grow">المنشورات المحفوظة</span>${icon('ChevronLeft', 17)}</button>
<div style="display:flex;gap:12px;flex-wrap:wrap;justify-content:center;padding:12px;font-size:14px"><a style="color:inherit;text-decoration:underline" href="/assets/privacy.html">سياسة الخصوصية</a><a style="color:inherit;text-decoration:underline" href="/assets/terms.html">شروط الاستخدام</a><a style="color:inherit;text-decoration:underline" href="/assets/safety.html">حماية الأطفال</a><a style="color:inherit;text-decoration:underline" href="/assets/delete.html">حذف الحساب</a></div>
   ${window.previewApi?'':'<button class="selection" data-act="safetyReport">بلاغ حماية طفل أو إساءة</button><button class="selection" data-act="blockList">الحسابات المحظورة</button><button class="selection danger-txt" data-act="deletion">طلب حذف الحساب والبيانات</button>'}
   ${window.previewApi ? '<button class="btn line" data-act="preview">عن المعاينة</button>' : `<button class="btn line danger-txt" data-act="logout">${icon('LogOut', 18)} تسجيل الخروج</button>`}`
  );
}
function refreshNav() {
  const here = mainNav.includes(state.page) ? state.page : 'more';
  $('nav').innerHTML = mainNav
    .map(
      (id) =>
        `<button data-act="go" data-id="${id}" ${id === here ? 'aria-current="page"' : ''}>${icon(screens[id][1], 20)}${screens[id][0]}</button>`
    )
    .join('');
  $('tools').innerHTML =
    smallBtn('search', 'Search', 'البحث في المنصة', '', '', 21) +
    `<button class="icon-btn" data-act="alerts" id="bell" aria-label="الإشعارات">${icon('Bell', 21)}<i hidden></i></button>
    <button class="user-btn" data-act="profile" aria-label="حسابي والإعدادات">${avatar(state.user.fullName, 'self')}${icon('ChevronDown', 15)}</button>`;
  updateDot();
}
function render() {
  if (!state.user) return;
  document.title = screens[state.page][0] + ' | ابن الهيثم';
  refreshNav();
  $('main').innerHTML = screens[state.page][2]();
  if (state.page === 'requests') loadRequests();
  if (state.page === 'games') Arena.mount();
  if (state.page === 'faculty') Faculty.mount();
  if (state.page === 'notes') StudentDesk.loadNotes();
}
function route() {
  const linked = location.hash.match(/^#post\/([a-f0-9]{24})$/);
  const raw = linked ? 'community' : location.hash.slice(1).split('/')[0];
  const page = Object.hasOwn(screens, raw)
    ? raw
    : Object.hasOwn(routeAliases, raw)
      ? routeAliases[raw]
      : 'home';
  closeModal();
  Arena.leave();
  state.page = page;
  state.filter =
    raw === 'announcements'
      ? 'news'
      : location.hash === '#community/saved'
        ? 'saved'
        : location.hash === '#community/news'
          ? 'news'
          : 'all';
  if (page === 'community' || page === 'home') {
    state.loadingFeed = true;
    state.feedError = '';
    refreshFeed(false, false).then(() => {
      if (page === state.page) render();
    });
  }
  if (page === 'library') {
    loadBooks().then(() => {
      if (!$('bookList')) return;
      $('bookList').innerHTML = bookList();
      const names = Array.from(new Set(state.books.map((b) => b.subject).filter(Boolean)));
      $('bookSubject').innerHTML =
        '<option value="">كل المواد</option>' +
        names.map((n) => `<option ${n === state.bookSubject ? 'selected' : ''}>${esc(n)}</option>`).join('');
    });
  }
  render();
  if (raw === 'assistant') assistantDialog();
  if (linked) openPost(linked[1]).catch((err) => toast(err.message));
  window.scrollTo(0, 0);
}
function go(page) {
  closeModal();
  if (page === 'home') {
    state.weekAhead = false;
    state.day = baghdad().day < 5 ? baghdad().day : 0;
  }
  if (page === 'library') resetBooks();
  if (page === 'planner') state.taskFilter = 'all';
  if (location.hash === '#' + page) route();
  else location.hash = page;
}
function resetBooks() {
  state.bookQuery = '';
  state.bookSubject = '';
  state.onlySaved = false;
}
function updateDot() {
  const count = state.activity.filter(
    (i) => !state.planner.seen || new Date(i.at) > new Date(state.planner.seen)
  ).length;
  const el = $('bell');
  if (el) {
    el.querySelector('i').hidden = !count;
    el.setAttribute('aria-label', 'الإشعارات' + (count ? '، ' + count + ' جديدة' : ''));
  }
}
async function updateActivity() {
  try {
    const d = await call('/campus/activity');
    state.activity = d.items;
    state.activityError = '';
    if ($('newItems') && d.latest !== state.latest && state.filter === 'all' && !state.loadingFeed)
      $('newItems').hidden = false;
    updateDot();
  } catch (e) {
    state.activityError = e.message;
  }
}
async function showAlerts() {
  await updateActivity();
  const body = state.activityError
    ? empty('Bell', 'تعذّر جلب الإشعارات', state.activityError)
    : state.activity
        .map(
          (
            i
          ) => `<button class="result" data-act="${i.type === 'post' ? 'post' : i.type === 'library' ? 'findBook' : 'go'}" data-id="${i.type === 'requests' ? 'requests' : i.id}">
    ${glyph(i.type === 'post' ? 'MessagesSquare' : i.type === 'library' ? 'LibraryBig' : 'FileText', !state.planner.seen || i.at > state.planner.seen ? 'jade' : 'blue')}
    <span class="grow"><b>${esc(i.title)}</b><span class="block">${esc(i.text)}</span><small>${when(i.at)}</small></span>${icon('ChevronLeft', 15)}</button>`
        )
        .join('') ||
      empty(
        'Bell',
        'لا توجد إشعارات حالياً',
        'ستجد هنا الردود على منشوراتك والإعلانات والملازم الجديدة وتحديثات طلباتك.'
      );
  modal('الإشعارات', `<div>${body}</div>`);
  if (state.activity.length && !state.activityError) {
    state.planner = await call('/campus/planner', 'PUT', { seen: true });
    updateDot();
  }
}
function resultRow(action, id, title, caption, symbol, tone = 'jade') {
  return `<button class="result" data-act="${action}" data-id="${esc(id)}">${glyph(symbol, tone, 19)}<span class="grow"><b>${esc(title)}</b><small class="block">${esc(caption)}</small></span>${icon('ChevronLeft', 15)}</button>`;
}
let searchTimer,
  searchSeq = 0;
function searchDialog() {
  modal(
    'البحث في المنصة',
    `<label class="control">${icon('Search', 18)}<input autofocus type="search" maxlength="80" aria-label="البحث" placeholder="مادة، ملزمة، منشور أو خدمة…" id="search" autocomplete="off"></label><div id="results"></div>`,
    true
  );
  searchNow('');
}
async function searchNow(value) {
  const seq = ++searchSeq,
    q = norm(value),
    box = $('results');
  if (!box) return;
  const matches = [];
  for (const [key, [name, symbol]] of Object.entries(screens)) {
    const alias =
      {
        library: 'ملازم ملفات المكتبة',
        planner: 'امتحانات واجبات مهام',
        grade: 'درجات نتائج',
        schedule: 'محاضرات جدول',
        community: 'أسئلة منشورات نقاش استطلاع',
        requests: 'طلب وثيقة تأييد',
        games: 'الالعاب لعبة ألعاب متصدرين المتصدرون المتصدرين تحدي اليوم نقاط ترتيب برق الرموز صيغ أزواج ميزان التفاعلات سلم العناصر',
        elements: 'الجدول الدوري عنصر العناصر رمز العدد الذري الوزن',
        notes: 'ملاحظات دفتر محاضرات تدوين',
        mass: 'الكتلة المولية حاسبة مول غرام صيغ',
        more: 'إعدادات',
      }[key] || '';
    if (
      (!q && ['games', 'library', 'community', 'planner', 'schedule'].includes(key)) ||
      (q && norm(name + ' ' + alias).includes(q))
    )
      matches.push(resultRow('go', key, name, 'قسم', symbol));
  }
  if (q) {
    if (norm('الإعلانات اخبار').includes(q))
      matches.push(resultRow('news', '', 'الإعلانات', 'مجتمع القسم', 'Megaphone'));
    for (const [name, [label, symbol]] of Object.entries(studyLabels)) {
      const words = {
        biology: ' الخلية خلايا النباتية الحيوانية البصل البلاستيدة الميتوكوندريا',
        hand: ' الكاميرا تشريح العظام العضلات الأعصاب الأوتار الأصابع الكف',
        experiments: ' تجارب تجربة كيمياء مختبر دمج ادمجهن خلط مواد تفاعل فيديو مزج محاكاة ذوبان',
        shield: ' ألعاب لعبة حرب معركة طائرات مسيّرات دراسة مراجعة كيمياء أحياء ثلاثية الأبعاد الزعيم',
      }[name] || '';
      if (norm(label + words).includes(q)) matches.push(resultRow(name, '', label, 'أدوات القسم', symbol, 'lilac'));
    }
    if (norm('المساعد الدراسي').includes(q))
      matches.push(resultRow('assistant', '', 'مساعد الدراسة', 'أداة', 'Sparkles'));
    for (const [index, [name, symbol]] of courses.entries())
      if (norm(name).includes(q))
        matches.push(resultRow('course', index, name, 'المواد الدراسية', symbol, 'lilac'));
    for (const b of state.books
      .filter((b) => norm([b.title, b.subject, b.stage, b.description].join(' ')).includes(q))
      .slice(0, 20))
      matches.push(resultRow('findBook', b._id, b.title, 'مكتبة الملازم', 'FileText', 'blue'));
    for (const t of state.planner.entries.filter((t) => norm(t.title).includes(q)).slice(0, 8))
      matches.push(
        resultRow('editEntry', t._id, t.title, 'سجل شخصي · ' + types[t.type], 'NotebookPen', 'amber')
      );
  }
  box.innerHTML = matches.join('') + (q ? '<div class="loading">البحث في المنشورات…</div>' : '');
  if (!q) return;
  clearTimeout(searchTimer);
  searchTimer = setTimeout(async () => {
    try {
      const d = await call('/campus/posts?q=' + encodeURIComponent(value.trim()));
      if (seq !== searchSeq) return;
      for (const p of d.posts)
        matches.push(
          resultRow(
            'post',
            p._id,
            p.body.slice(0, 85) || 'منشور بصورة',
            kinds[p.kind][0] + ' · ' + p.name,
            'MessagesSquare',
            'jade'
          )
        );
      box.innerHTML =
        matches.join('') || empty('Search', 'ماكو نتائج مطابقة', 'جرّب كلمة أقصر أو ابحث باسم المادة.');
    } catch (e) {
      if (seq === searchSeq) box.innerHTML = matches.join('') + '<p class="muted">' + esc(e.message) + '</p>';
    }
  }, 280);
}
function assistantDialog() {
  modal(
    'مساعد الدراسة',
    `<p class="muted">دليل تلقائي يعتمد على جدول القسم ومهامك والملازم المتاحة. اسأل عن يوم أو مادة، أو اختر من الأسئلة التالية.</p>
    <div class="row wrap">${['محاضرات اليوم', 'جدول الغد', 'أقرب امتحان', 'المهام المتبقية', 'ملازم العضوية'].map((s) => chip('prompt', s, s, false)).join('')}</div>
    <div id="messages" aria-live="polite"></div>
    <form class="row" id="ask"><input aria-label="سؤالك" name="q" placeholder="مثلاً، شنو جدول الخميس؟" required maxlength="120"><button class="btn" aria-label="إرسال">${icon('Send', 18)}</button></form>`
  );
}
function answerQuestion(raw) {
  const q = norm(raw);
  if (!q) return;
  const today = baghdad(),
    day = days.findIndex((d) => q.includes(norm(d).slice(2)));
  let body = '';
  if (/لعب|العاب|تحدي|متصدر|ترتيب/.test(q))
    body = resultRow('go', 'games', 'الألعاب والمتصدّرون', 'تحدّي اليوم وجولات الكيمياء', 'CampusPad');
  else if (/كتل|مولي|حاسب/.test(q))
    body = resultRow('go', 'mass', 'حاسبة الكتلة المولية', 'أدخل صيغة المركّب', 'Calculator');
  else if (/عنصر|عناصر|دوري|ذري/.test(q))
    body = resultRow('go', 'elements', 'الجدول الدوري', 'ابحث بالاسم أو الرمز', 'Atom');
  else if (/دفتر|ملاحظ/.test(q))
    body = resultRow('go', 'notes', 'دفتر ملاحظاتي', 'كتابة وتنظيم ملاحظاتك الخاصة', 'NotebookPen');
  else if (/مهم|مهام|واجب|امتحان|اختبار/.test(q)) {
    const todo = tasks().filter((t) => !t.done && (!/امتحان|اختبار/.test(q) || t.type === 'exam'));
    body =
      todo
        .slice(0, 5)
        .map((t) => resultRow('editEntry', t._id, t.title, dateText(t.date), 'ListChecks'))
        .join('') || 'ما عندك مواعيد مسجّلة من هذا النوع.';
    body += '<button class="link" data-act="go" data-id="planner">عرض المهام والامتحانات</button>';
  } else if (day >= 0 || /اليوم|الغد|غدا|باجر|جدول|محاضر/.test(q)) {
    const d = day >= 0 ? day : (today.day + (/غد|باجر/.test(q) ? 1 : 0)) % 7;
    body =
      '<b>' +
      days[d] +
      '</b>' +
      (forDay(d).map(lectureRow).join('') || '<p>لا توجد محاضرات مدرجة في هذا اليوم.</p>');
  } else if (/طلب|تأييد|تاييد|وثيق/.test(q))
    body = resultRow('go', 'requests', 'الطلبات الإدارية', 'قدّم طلباً وتابع الرد', 'FileText');
  else {
    const course = q.includes('لاعضويه')
      ? 1
      : courses.findIndex(([c]) => q.includes(norm(c.replace('الكيمياء ', ''))));
    if (course !== -1)
      body = resultRow('course', course, courses[course][0], 'عرض المحاضرات والملازم', 'BookOpen');
    else if (/ملزم|ملازم|مكتب/.test(q))
      body = resultRow('go', 'library', 'المكتبة', 'فتح الملازم', 'LibraryBig');
    else
      body =
        'أقدر أساعدك بالجدول والمواعيد والمواد. للأسئلة الدراسية تقدر تسأل زملاءك.' +
        resultRow('compose', 'question', 'طرح سؤال', 'مجتمع القسم', 'MessagesSquare');
  }
  $('messages').innerHTML = `<p class="hint">${esc(raw)}</p><div class="answer-box">${body}</div>`;
  $('ask').reset();
}
async function saveKey(key) {
  const active = !state.planner.saved.includes(key);
  state.planner = await call('/campus/planner', 'PUT', { key, active });
  if (state.page === 'community' && state.filter === 'saved') await refreshFeed();
  else if (state.page === 'library' && state.onlySaved) $('bookList').innerHTML = bookList();
  document.querySelectorAll('[data-act=save]').forEach((b) => {
    if (b.dataset.id === key) b.outerHTML = saveButton(key);
  });
  return active ? 'تم الحفظ' : 'تمت الإزالة من المحفوظات';
}
async function press(btn) {
  const { act, id, index } = btn.dataset;
  switch (act) {
    case 'go':
      return go(id);
    case 'nextClass':
      state.day = nextClass().day;
      state.weekAhead = state.day < baghdad().day;
      return go('schedule');
    case 'profile':
      return profile();
    case 'theme':
      setTheme(document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark');
      return profile();
    case 'preview':
      return modal(
        'معاينة تفاعلية',
        '<p>هذه بيانات توضيحية لتجربة المنصة. تبقى تغييراتك في هذه الجلسة فقط، ولا تتصل المعاينة بقاعدة بيانات الجامعة أو بحسابك.</p><button class="btn" data-act="close">متابعة التجربة</button>'
      );
    case 'deletion':
      return confirmAction('طلب حذف الحساب والبيانات','ترسل الإدارة تأكيداً بعد مراجعة هويتك. يشمل الطلب الحساب والمشاركات وبيانات الدراسة. لا يحدث الحذف فوراً.','إرسال الطلب',async()=>{
        await call('/admin-requests','POST',{category:'الخصوصية',title:'حذف الحساب والبيانات',details:'أطلب حذف حسابي وجميع بياناتي المرتبطة به. يرجى تأكيد الحذف عبر بريد الحساب.'});toast('أُرسل طلب الحذف إلى الإدارة');
      });
    case 'safetyReport': {
      modal('إبلاغ عن إساءة أو خطر على طفل',`<p>اذكر ما حدث فقط. لا ترفق صوراً أو بيانات حساسة. يتلقى فريق الإدارة بلاغك مع بيانات حسابك.</p><textarea id="safetyBody" maxlength="1500" rows="4" placeholder="وصف البلاغ" style="width:100%"></textarea><button id="safeSend" class="btn">إرسال للإدارة</button>`);
      $('safeSend').onclick=e=>attempt(e.currentTarget,async()=>{
        const desc=$('safetyBody').value.trim();if(desc.length<3)throw Error('اكتب وصفاً للبلاغ');
        await call('/admin-requests','POST',{title:'بلاغ سلامة ومراجعة حساب',category:'سلامة الأطفال والمجتمع',details:'منشور '+(id||'عام')+' / تعليق '+(btn.dataset.comment||'—')+' — '+desc});
        closeModal();toast('وصل البلاغ للإدارة');
      });return;
    }
    case 'blockAuthor':
      return confirmAction('حظر الحساب','تختفي منشوراتكما وتعليقاتكما عن بعضكما في المجتمع.','حظر',async()=>{
        await call('/campus/posts/'+id+'/block','PUT',{comment:btn.dataset.comment||''});location.replace('/ibn_alhaytham_student_portal.html#community');location.reload();
      });
    case 'blockList':{
      const {list}=await call('/campus/blocks');
      return modal('الحسابات المحظورة',list.map(b=>`<button class="selection" data-act="unblockAuthor" data-id="${esc(b.target)}">رفع الحظر عن ${esc(b.name)}</button>`).join('')||'<p>لا توجد حسابات محظورة.</p>');
    }
    case 'unblockAuthor':
      await call('/campus/blocks/'+id,'DELETE');closeModal();toast('رُفع الحظر');return refreshFeed();
    case 'logout':
      return confirmAction('تسجيل الخروج', 'هل تريد تسجيل الخروج من حسابك؟', 'تسجيل الخروج', async () => {
        await call('/auth/logout', 'POST');
        location.replace('index.html');
      });
    case 'search':
      return searchDialog();
    case 'alerts':
      return showAlerts();
    case 'assistant':
      return assistantDialog();
    case 'prompt':
      return answerQuestion(id);
    case 'news':
    case 'saved':
      return go('community/' + act);
    case 'day':
      state.day = Number(id);
      return render();
    case 'lecture':
      return showLecture(id);
    case 'week':
      return modal(
        'الجدول الأسبوعي',
        days
          .slice(0, 5)
          .map((d, i) => `<section><h3>${d}</h3>${forDay(i).map(lectureRow).join('')}</section>`)
          .join(''),
        true
      );
    case 'course':
      return courseDialog(Number(id));
    case 'lab':
      return labDialog();
    case 'chooseLab':
      state.planner = await call('/campus/planner', 'PUT', { group: Number(id) });
      closeModal();
      if (state.page !== 'requests') render();
      return toast('تم تحديث مجموعة المختبر');
    case 'entry':
      return entryDialog(id);
    case 'forClass':
      return entryDialog('task', '', 'مراجعة ' + courses[Number(id)][0]);
    case 'editEntry':
      return entryDialog('', id);
    case 'removeEntry':
      return confirmAction('حذف السجل', 'هل تريد حذف هذا السجل من حسابك؟', 'حذف', async () => {
        state.planner = await call('/campus/entries/' + id, 'DELETE');
        render();
      });
    case 'tasks':
      state.taskFilter = id;
      return render();
    case 'answer':
      if (answer < 0) answer = Number(id);
      return updateQuiz();
    case 'nextQuiz':
      quizIndex = (quizIndex + 1) % quiz.length;
      answer = -1;
      return updateQuiz();
    case 'reloadRequests':
      return loadRequests();
    case 'reloadBooks':
      await loadBooks();
      return render();
    case 'resetBooks':
      resetBooks();
      return render();
    case 'bookmarks':
      state.onlySaved = !state.onlySaved;
      return render();
    case 'sampleBook': {
      const book = state.books.find((b) => b._id === id);
      if (book?.sample)
        modal(
          book.title,
          `<p class="preserve">${esc(book.sample)}</p><button class="btn" data-act="close">تم</button>`
        );
      return;
    }
    case 'findBook':
    case 'courseBooks': {
      resetBooks();
      if (act === 'findBook') {
        await loadBooks();
        const book = state.books.find((b) => b._id === id);
        if (!book) throw Error('الملزمة غير متاحة حالياً.');
        state.bookQuery = book.title;
      } else if (id !== '') state.bookQuery = courses[Number(id)][0].replace('الكيمياء ', '');
      closeModal();
      if (state.page === 'library') render();
      else location.hash = 'library';
      return;
    }
    case 'photo':
      return composeDialog('discussion','',true);
    case 'compose':
      return composeDialog(id);
    case 'askCourse':
      return composeDialog('question', courses[Number(id)][0]);
    case 'kind':
      return selectKind(id);
    case 'post':
      return openPost(id);
    case 'copyPost':
      return copyPostLink(id);
    case 'replyFocus':
      return $('reply').elements.reply.focus();
    case 'like':
    case 'vote':
      return reactPost(act, id, index);
    case 'save':
      return toast(await saveKey(id));
    case 'saveMenu': {
      const msg = await saveKey(id);
      closeModal();
      return toast(msg);
    }
    case 'postMenu':
      return postMenu(detailPost?._id === id ? detailPost : state.posts.find((p) => p._id === id));
    case 'removePost':
      return confirmAction('حذف المنشور', 'سيُحذف المنشور وتعليقاته من المجتمع.', 'حذف المنشور', async () => {
        await call('/campus/posts/' + id, 'DELETE');
        if (['home', 'community'].includes(state.page)) await refreshFeed();
        toast('تم حذف المنشور');
      });
    case 'removeReply': {
      const postId = detailPost._id;
      return confirmAction('حذف التعليق', 'هل تريد حذف تعليقك؟', 'حذف', async () => {
        const { post } = await call('/campus/posts/' + postId + '/comments/' + id, 'DELETE');
        replacePost(post);
        toast('تم حذف التعليق');
      });
    }
    case 'report':
      return confirmAction(
        'إبلاغ الإدارة',
        'ستراجع الإدارة المنشور وتعليقاته. لن يُعرض اسمك لصاحب المنشور.',
        'إرسال البلاغ',
        async () => {
          const { post } = await call('/campus/posts/' + id + '/report', 'PUT');
          replacePost(post);
          toast('وصل بلاغك للإدارة');
        },
        false
      );
    case 'filter':
      state.filter = id;
      return refreshFeed();
    case 'reloadFeed':
      return refreshFeed();
    case 'morePosts':
      return refreshFeed(true);
    case 'retry':
      return startPortal();
    default:
      return studyAction(act, id);
  }
}
document.addEventListener('click', (event) => {
  const btn = event.target.closest('button[data-act]');
  if (!btn || btn.dataset.act === 'close') return;
  attempt(btn, () => press(btn));
});
document.addEventListener('submit', (e) => {
  const form = e.target;
  const submit = {
    entry: entryForm,
    editFlash: saveFlash,
    adminRequestForm: requestForm,
    compose: postForm,
    reply: replyForm,
    ask: (f) => answerQuestion(f.elements.q.value),
  }[form.id];
  if (!submit) return;
  e.preventDefault();
  attempt(form.querySelector('button[type=submit],button:not([type])'), () => submit(form));
});
document.addEventListener('input', (e) => {
  if (e.target.id === 'search') searchNow(e.target.value);
  if (e.target.id === 'bookQuery') {
    state.bookQuery = e.target.value;
    $('bookList').innerHTML = bookList();
  }
});
document.addEventListener('change', async (e) => {
  const el = e.target;
  if (el.id === 'bookSubject') {
    state.bookSubject = el.value;
    $('bookList').innerHTML = bookList();
  }
  if (el.dataset.task) {
    const done = el.checked;
    await attempt(el, async () => {
      try {
        state.planner = await call('/campus/entries/' + el.dataset.task, 'PATCH', { done });
        render();
      } catch (err) {
        el.checked = !done;
        throw err;
      }
    });
  }
});
document.addEventListener('keydown', (e) => {
  if (
    (e.ctrlKey || e.metaKey) &&
    e.key.toLowerCase() === 'k' &&
    state.user &&
    !$('introPlayer') &&
    !$('moleculeLab') &&
    !$('modal').open
  ) {
    e.preventDefault();
    searchDialog();
  }
});
let todayKey = baghdad().date;
async function startPortal() {
  try {
    const [account, planner] = await Promise.all([call('/auth/me'), call('/campus/planner')]);
    state.user = account.user;
    state.planner = planner;
    state.day = baghdad().day < 5 ? baghdad().day : 0;
    route();
    startStudyClock();
    window.moleculeLab?.connect({
      id: state.user.id,
      async save(card) {
        if (state.planner.cards?.some((c) => c.front === card.front && c.back === card.back))
          return 'البطاقة موجودة في بطاقاتك';
        state.planner = await call('/campus/cards', 'POST', card);
        return 'أُضيفت إلى بطاقاتك';
      },
    });
    if (window.moleculeLab?.linkId()) moleculeLab.open(moleculeLab.linkId());
    else departmentFilm.welcome();
    window.addEventListener('hashchange', route);
    if (state.page !== 'library') loadBooks();
    updateActivity();
    setInterval(() => {
      if (document.hidden) return;
      updateActivity();
      const now = baghdad();
      if (todayKey !== now.date) {
        todayKey = now.date;
        state.weekAhead = false;
        state.day = now.day < 5 ? now.day : 0;
        if (['home', 'schedule'].includes(state.page)) render();
      }
      if ($('welcome')) $('welcome').innerHTML = hero();
    }, 60000);
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden) updateActivity();
    });
    window.addEventListener('pageshow', (e) => {
      if (e.persisted) location.reload();
    });
  } catch (e) {
    $('main').innerHTML =
      `<div class="card">${empty('CircleAlert', 'تعذّر فتح البوابة', e.message, '<button class="btn" data-act="retry">أعد المحاولة</button>')}</div>`;
  }
}
initUI();
startPortal();

