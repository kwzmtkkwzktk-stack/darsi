'use strict';
// Times in minutes after midnight, Baghdad. The source timetable lists start times only except for the given ranges.
const days = ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];
const groups = ['كل المجاميع', 'ب₁', 'ب₂', 'ب₃'];
const organic = 'الكيمياء العضوية',
  inorganic = 'الكيمياء اللاعضوية',
  analysis = 'الكيمياء التحليلية',
  bio = 'علوم الحياة';
const courses = [
  [organic, 'Atom', 'jade'],
  [inorganic, 'FlaskRound', 'lilac'],
  [analysis, 'FlaskConical', 'blue'],
  [bio, 'Dna', 'jade'],
  ['علم نفس النمو والتربوي', 'BrainCircuit', 'amber'],
  ['الديمقراطية وحقوق الإنسان', 'Landmark', 'amber'],
  ['أصول التربية والتعليم', 'School', 'lilac'],
  ['اللغة العربية', 'BookOpen', 'jade'],
  ['التربية الفنية / التربية الرياضية', 'Volleyball', 'amber'],
  ['اللغة الإنكليزية', 'Languages', 'blue'],
  ['السلامة والأمن الكيميائي', 'ShieldCheck', 'jade'],
  ['حاسوب 1', 'Laptop', 'lilac'],
  ['الرياضيات والإحصاء', 'Calculator', 'blue'],
];
function lec(start, n, room = '', teacher = '', end = null) {
  return { start, subject: courses[n][0], n, room, teacher, end };
}
function labs(end, ...order) {
  return { start: 750, end, order, subject: 'المختبرات', n: 2 };
}
const weekly = [
  [
    lec(810, 0, 8, 'د. هدى'),
    lec(870, 0, 8, 'د. هدى'),
    lec(930, 3, 11, 'د. سوزان'),
    lec(990, 4, 10),
    lec(1050, 4, 10),
  ],
  [
    labs(1050, 2, 0, 3),
    lec(810, 1, 11, 'د. رياض'),
    lec(870, 1, 11, 'د. رياض'),
    lec(1050, 5, 10, 'أستاذ مصطفى'),
  ],
  [labs(930, 3, 2, 0), lec(810, 6, '', 'د. فهد / د. سهاد'), lec(990, 7, 11, 'م.م. رنين')],
  [
    lec(810, 8, '', 'وحدة النشاط الرياضي', 870),
    lec(930, 9, 7, 'د. ميادة'),
    lec(990, 10, 11, 'أستاذ حيدر'),
    lec(1050, 11, 10, 'م. سوسن'),
  ],
  [labs(870, 0, 3, 2), lec(930, 2, 7, 'د. جاسم'), lec(990, 2, 7, 'د. جاسم'), lec(1050, 12, 7, 'م.م. إيمان')],
  [],
  [],
];
function baghdad(now = new Date()) {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat('en-GB', {
      timeZone: zone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
    })
      .formatToParts(now)
      .map((t) => [t.type, t.value])
  );
  const date = [parts.year, parts.month, parts.day].join('-');
  return { date, day: new Date(date).getUTCDay(), minutes: Number(parts.hour) * 60 + Number(parts.minute) };
}
function shiftDay(date, delta) {
  return new Date(Date.parse(date) + 86400000 * delta).toISOString().slice(0, 10);
}
function clock(min) {
  return (Math.floor(min / 60) % 12 || 12) + ':' + String(min % 60).padStart(2, '0');
}
function range(r) {
  return `<span class="time"><bdi dir="ltr">${clock(r.start)}${r.end ? '–' + clock(r.end) : ''}</bdi> م</span>`;
}
function forDay(day, group = state.planner.group) {
  return weekly[day]
    .map((row, i) => {
      const base = { ...row, id: day + '-' + i, day };
      if (!row.order || !group) return base;
      const n = row.order[group - 1],
        start = n === 2 ? 870 : 750;
      return {
        ...base,
        subject: 'مختبر ' + courses[n][0],
        n,
        start,
        end: row.end > start ? row.end : null,
        room: '',
        group,
      };
    })
    .sort((a, b) => a.start - b.start);
}
function nextClass(now = baghdad()) {
  for (let n = 0; n <= 7; n++) {
    const day = (now.day + n) % 7;
    const row = forDay(day).find((r) => n > 0 || r.start >= now.minutes);
    if (row) return { ...row, relative: n === 0 ? 'اليوم' : n === 1 ? 'غداً' : days[day] };
  }
}
function lectureRow(r) {
  const tone = courses[r.n][2];
  let info = [r.room ? 'قاعة ' + r.room : '', r.teacher].filter(Boolean).join(' · ');
  if (r.order)
    info = r.group
      ? 'المجموعة ' + groups[r.group]
      : r.order.map((n, i) => groups[i + 1] + ' ' + courses[n][0].replace('الكيمياء ', '')).join(' · ');
  return `<button class="lecture" data-act="lecture" data-id="${r.id}">
    ${range(r)}<i class="${tone}"></i><span class="grow"><b>${r.subject}</b>
    ${info ? '<small>' + info + '</small>' : ''}</span>${icon('ChevronLeft', 16)}</button>`;
}
function dayTabs() {
  const today = baghdad();
  return `<div class="day-tabs">${days
    .slice(0, 5)
    .map((d, i) => {
      const date = shiftDay(today.date, i - today.day + (state.weekAhead || today.day >= 5 ? 7 : 0));
      return `<button data-act="day" data-id="${i}" aria-pressed="${i === state.day}" class="${!state.weekAhead && today.day === i ? 'today' : ''}" title="${dateText(date)}"><span>${d}</span><b>${Number(date.slice(-2))}</b></button>`;
    })
    .join('')}</div>`;
}
function scheduleCard() {
  const day = state.day,
    now = baghdad();
  const rows = forDay(day);
  return `<div class="card timetable">${dayTabs()}
    ${now.day >= 5 ? '<div class="muted offday">لا توجد محاضرات اليوم. هذا جدول الأسبوع القادم.</div>' : state.weekAhead ? '<div class="muted offday">الأسبوع القادم</div>' : ''}
    ${rows.map(lectureRow).join('')}
    ${rows.some((r) => r.order) ? `<button class="group-link" data-act="lab">${icon('SlidersHorizontal', 16)} ${state.planner.group ? 'المجموعة ' + groups[state.planner.group] : 'اختر مجموعتك المختبرية'}${icon('ChevronLeft', 14)}</button>` : ''}
  </div>`;
}
function scheduleScreen() {
  return `${pageHead('الجدول الدراسي', 'الكيمياء · المرحلة الأولى · الدراسة المسائية', `<button class="btn soft" data-act="lab">${icon('SlidersHorizontal', 18)} ${groups[state.planner.group]}</button>`)}
  <div class="split">
    <section class="stack">
      <div class="between"><h2>محاضرات ${days[state.day]}</h2><button class="link" data-act="week">${icon('CalendarDays', 17)} الأسبوع كاملاً</button></div>
      ${scheduleCard()}
      <div class="hint">تبدأ المختبرات الساعة 12:30 ظهراً، ويبدأ مختبر التحليلية الساعة 2:30 م. جميع المواعيد بتوقيت بغداد.</div>
    </section>
    <aside class="stack">${taskSummary()}${serviceCard()}</aside>
  </div>`;
}
function showLecture(id) {
  const [day] = id.split('-').map(Number),
    r = forDay(day).find((c) => c.id === id);
  if (!r) return;
  const choices = r.order
    ? r.order
        .map(
          (n, i) =>
            `<div class="between"><span class="tag ${i + 1 === state.planner.group ? 'jade' : ''}">${groups[i + 1]}</span><b class="grow">${courses[n][0]}</b>${range({ start: n === 2 ? 870 : 750 })}</div>`
        )
        .join('')
    : '';
  modal(
    r.subject,
    `<div class="row">${glyph(courses[r.n][1], courses[r.n][2])}<div><b>${days[r.day]} · ${range(r)}</b>
   <p class="muted">${[r.room ? 'القاعة ' + r.room : '', r.teacher].filter(Boolean).join(' · ')}</p></div></div>
   ${choices}${r.order ? '<button class="btn soft" data-act="lab">تحديد المجموعة</button>' : ''}
   <div class="row wrap"><button class="btn grow" data-act="courseBooks" data-id="${r.order && !r.group ? '' : r.n}">${icon('LibraryBig', 17)} المكتبة</button>
   <button class="btn line grow" data-act="forClass" data-id="${r.n}">${icon('Plus', 17)} مهمة للمادة</button></div>`
  );
}
function labDialog() {
  modal(
    'المجموعة المختبرية',
    `<p class="muted">اختر مجموعتك لتظهر مواعيد مختبراتك في الجدول. يمكنك تغييرها في أي وقت.</p>
  <div class="stack">${groups.map((g, i) => `<button class="selection ${state.planner.group === i ? 'on' : ''}" data-act="chooseLab" data-id="${i}">${i ? 'المجموعة ' : ''}${g} ${state.planner.group === i ? icon('Check') : ''}</button>`).join('')}</div>`
  );
}
function courseScreen() {
  return `${pageHead('المواد الدراسية', 'اختر مادة لعرض مواعيدها والملازم المرتبطة بها.')}
  <div class="tile-grid">${courses.map(([name, symbol, color], i) => `<button class="card service" data-act="course" data-id="${i}">${glyph(symbol, color)}<b class="grow">${name}</b>${icon('ChevronLeft', 17)}</button>`).join('')}</div>`;
}
function courseDialog(n) {
  const times = weekly.flatMap((_, i) =>
    forDay(i, 0).filter((r) => (r.order ? r.order.includes(n) : r.n === n))
  );
  modal(
    courses[n][0],
    `<div class="stack">${times.map((r) => `<button class="selection" data-act="lecture" data-id="${r.id}"><span>${days[r.day]} ${r.order ? ' · مختبر ' + groups[r.order.indexOf(n) + 1] : ''}<small class="block">${r.teacher || ''}</small></span>${range(r.order ? { start: n === 2 ? 870 : 750 } : r)}</button>`).join('')}</div>
   <div class="row wrap"><button class="btn" data-act="courseBooks" data-id="${n}">ملازم المادة</button><button class="btn soft" data-act="askCourse" data-id="${n}">اسأل زملاءك</button></div>`
  );
}
