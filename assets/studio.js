'use strict';
const studyLabels = {
  practice: ['اختبر نفسك', 'BrainCircuit'],
  cards: ['بطاقات المراجعة', 'Layers'],
  timer: ['مؤقّت التركيز', 'Timer'],
  watchIntro: ['فيلم القسم', 'CirclePlay'],
  molecules: ['مختبر الجزيئات', 'Atom'],
  biology: ['مختبر الأحياء', 'Microscope'],
  hand: ['اليد · تتبّع بالكاميرا', 'Hand'],
  experiments: ['التجارب', 'FlaskConical'],
  shield: ['لعبة درع المختبر 3D', 'Target'],
};
function studyTools() {
  const open = tasks().filter((row) => !row.done).length;
  const list = [
    ['practice', 'BrainCircuit', 'اختبر نفسك', 'أسئلة مع التصحيح', 'lilac'],
    ['cards', 'Layers', 'بطاقاتي', 'مراجعة تفاعلية', 'jade'],
    ['timer', 'Timer', 'مؤقّت التركيز', 'جلسة دراسة', 'amber'],
    ['go', 'ListChecks', 'مهامي', open ? 'المتبقّي ' + open : 'المهام والامتحانات', 'blue'],
  ];
  return `<nav class="study-tools" aria-label="أدوات الدراسة">${list
    .map(
      ([act, symbol, label, note, tone]) => `
   <button data-act="${act}" data-id="${act === 'go' ? 'planner' : ''}">${glyph(symbol, tone, 23)}
   <span><b>${label}</b><small>${note}</small></span>${icon('ChevronLeft', 16)}</button>`
    )
    .join('')}</nav>`;
}
function shuffleList(items) {
  const result = items.slice();
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}
let round;
function startRound(bank = quiz) {
  round = { bank: shuffleList(bank), at: 0, misses: [], choice: null };
  questionView();
}
function questionView() {
  const { bank, at, choice, misses } = round;
  if (at === bank.length) {
    const score = bank.length - misses.length;
    modal(
      'نتيجة الاختبار',
      `<div class="score-box">${glyph('Award', 'amber', 29)}<h2>${score} من ${bank.length}</h2><p>${misses.length ? 'راجع الإجابات وجرّب مرة أخرى.' : 'أحسنت، كل إجاباتك صحيحة!'}</p></div>
   ${misses.map(([q, opts, correct, why]) => `<div class="missed"><b>${esc(q)}</b><p>${esc(opts[correct])} · ${esc(why)}</p></div>`).join('')}
   ${misses.length ? '<button data-act="mistakes" class="btn">راجع الأسئلة التي أخطأت فيها</button>' : ''}
   <button data-act="practice" class="btn soft">اختبار جديد</button>`
    );
    return;
  }
  const [q, opts, correct, why, topic] = bank[at];
  const done = choice !== null;
  modal(
    'اختبر نفسك',
    `<div class="between"><span class="tag lilac">${esc(topic)}</span><small>السؤال ${at + 1} من ${bank.length}</small></div>
 <progress class="round-progress" aria-label="تقدّم الاختبار" value="${at + Number(done)}" max="${bank.length}"></progress>
 <h3>${esc(q)}</h3>
 <div class="answers">${opts.map((s, i) => `<button class="selection ${done ? (i === correct ? 'right' : i === choice ? 'wrong' : '') : ''}" data-act="pick" data-id="${i}" ${done ? 'disabled' : ''}><bdi>${esc(s)}</bdi>${icon(done && i === correct ? 'CircleCheck' : done && i === choice ? 'X' : 'Circle', 17)}</button>`).join('')}</div>
 ${
   done
     ? `<div class="hint" role="status"><b>${choice === correct ? 'أحسنت!' : 'الصحيح هو ' + esc(opts[correct]) + '.'}</b> ${esc(why)}</div>
 <button class="btn" data-act="nextQuestion" autofocus>${at === bank.length - 1 ? 'عرض النتيجة' : 'السؤال التالي'}${icon('ArrowLeft', 18)}</button>`
     : ''
 }`
  );
}
const baseDeck = quiz.map(([front, opts, correct, why]) => ({ front, back: opts[correct] + '\n' + why }));
let deck = [],
  cardIndex = 0,
  reverseSide = false;
function openDeck() {
  deck = [...(state.planner.cards || [])].reverse().concat(baseDeck);
  drawCard(0);
}
function drawCard(index, flip = false) {
  cardIndex = (index + deck.length) % deck.length;
  reverseSide = flip;
  const current = deck[cardIndex];
  modal(
    'بطاقات المراجعة',
    `
 <div class="between"><small>البطاقة ${cardIndex + 1} من ${deck.length}</small><button class="btn sm soft" data-act="newCard">${icon('Plus', 17)} إضافة بطاقة</button></div>
 <button data-act="flip" aria-label="${flip ? 'إظهار السؤال' : 'إظهار الجواب'}" class="flash ${flip ? 'back' : ''}">
  <small>${current._id ? 'بطاقتي' : 'أساسيات الكيمياء'} · ${flip ? 'الجواب' : 'السؤال'}</small>
  <b dir="auto">${esc(flip ? current.back : current.front)}</b>
  <span>${icon('FlipHorizontal2', 18)} ${flip ? 'الرجوع للسؤال' : 'اضغط لإظهار الجواب'}</span>
 </button>
 <div class="between"><button class="btn line" data-act="prevCard">${icon('ChevronRight', 16)} السابقة</button>${smallBtn('shuffleCards', 'Shuffle', 'خلط البطاقات')}<button class="btn" data-act="nextCard">التالية${icon('ChevronLeft', 16)}</button></div>
 ${current._id ? `<div class="between"><button class="link" data-act="editCard">${icon('PencilLine', 16)} تعديل البطاقة</button><button class="link danger-txt" data-act="removeCard">${icon('Trash2', 16)} حذف</button></div>` : ''}`
  );
}
function cardForm({ front = '', back = '', _id = '' } = {}) {
  if (!_id && state.planner.cards?.length >= 250)
    throw Error('بلغت الحدّ الأقصى وهو ٢٥٠ بطاقة. احذف بطاقة لإضافة أخرى.');
  modal(
    _id ? 'تعديل البطاقة' : 'بطاقة جديدة',
    `<form id="editFlash" class="form" data-id="${esc(_id)}">
 <label class="field">السؤال<textarea rows="3" dir="auto" maxlength="1500" required autofocus name="front" placeholder="ما الذي تريد تذكّره؟">${esc(front)}</textarea></label>
 <label class="field">الجواب<textarea rows="4" dir="auto" maxlength="1500" required name="back" placeholder="اكتب الجواب هنا">${esc(back)}</textarea></label>
 <small>تُحفظ هذه البطاقة في حسابك فقط.</small>
 <button type="submit" class="btn">${icon('BookmarkPlus', 18)} حفظ البطاقة</button></form>`
  );
}
async function saveFlash(form) {
  const id = form.dataset.id;
  const front = form.elements.front.value.trim(),
    back = form.elements.back.value.trim();
  if (!front || !back) throw Error('اكتب السؤال والجواب أولاً.');
  state.planner = await call('/campus/cards' + (id ? '/' + id : ''), id ? 'PATCH' : 'POST', { front, back });
  if (!form.isConnected) return;
  openDeck();
  if (id) drawCard(deck.findIndex((c) => c._id === id));
  toast('تم حفظ البطاقة');
}
// A deadline keeps the timer accurate when the phone suspends background tabs.
let sessionClock, clockLoop;
const clockKey = () => 'focus.' + state.user.id;
function saveClock() {
  localSet(clockKey(), JSON.stringify(sessionClock));
}
function resetClock(minutes = 25) {
  sessionClock = { minutes, left: minutes * 60000, end: 0 };
  saveClock();
  tickClock();
}
function startStudyClock() {
  try {
    sessionClock = JSON.parse(localGet(clockKey()));
  } catch {}
  if (
    !sessionClock ||
    ![15, 25, 45].includes(sessionClock.minutes) ||
    !Number.isFinite(sessionClock.left) ||
    !Number.isFinite(sessionClock.end)
  )
    resetClock();
  tickClock();
  document.addEventListener('visibilitychange', tickClock);
  window.addEventListener('storage', (e) => {
    if (e.key !== 'ih.' + clockKey() || !e.newValue) return;
    try {
      const data = JSON.parse(e.newValue);
      if ([15, 25, 45].includes(data?.minutes) && Number.isFinite(data.left) && Number.isFinite(data.end)) {
        sessionClock = data;
        tickClock();
        if ($('clockText')) showClock();
      }
    } catch {}
  });
}
function remaining() {
  return sessionClock.end ? Math.max(0, sessionClock.end - Date.now()) : sessionClock.left;
}
function tickClock() {
  const ms = remaining(),
    s = Math.ceil(ms / 1000),
    digits = (n) => String(n).padStart(2, '0');
  const stamp = digits(Math.floor(s / 60)) + ':' + digits(s % 60);
  if (ms === 0 && sessionClock.end) {
    sessionClock.left = 0;
    sessionClock.end = 0;
    saveClock();
    if ($('clockText')) showClock();
    else toast('اكتملت جلسة التركيز. حان وقت الاستراحة!');
  }
  if ($('clockText')) {
    $('clockText').textContent = stamp;
    $('clockRing').style.setProperty('--fraction', 100 - ms / (sessionClock.minutes * 600) + '%');
  }
  const mini = $('miniClock');
  mini.hidden = !sessionClock.end;
  if (!mini.hidden) mini.innerHTML = icon('Timer', 18) + '<bdi dir="ltr">' + stamp + '</bdi>';
  if (sessionClock.end && !clockLoop) clockLoop = setInterval(tickClock, 500);
  if (!sessionClock.end && clockLoop) {
    clearInterval(clockLoop);
    clockLoop = null;
  }
}
function showClock() {
  const running = !!sessionClock.end,
    done = remaining() === 0;
  modal(
    'مؤقّت التركيز',
    `
 <div class="segment">${[15, 25, 45].map((n) => `<button data-act="duration" data-id="${n}" ${running ? 'disabled' : ''} aria-pressed="${sessionClock.minutes === n}" class="${sessionClock.minutes === n ? 'on' : ''}">${n} دقيقة</button>`).join('')}</div>
 <div id="clockRing"><div><bdi dir="ltr" id="clockText" role="timer"></bdi><small>${done ? 'أحسنت! حان وقت الراحة' : running ? 'جلسة التركيز مستمرّة' : 'وقت الدراسة'}</small></div></div>
 <div class="clock-actions"><button class="btn" data-act="toggleClock">${icon(running ? 'Pause' : 'Play', 18)}${running ? 'إيقاف مؤقت' : !done && sessionClock.left < sessionClock.minutes * 60000 ? 'متابعة' : 'ابدأ الجلسة'}</button>
 ${smallBtn('resetClock', 'RotateCcw', 'إعادة ضبط المؤقّت')}</div>
 <small class="clock-tip">يمكنك إغلاق النافذة ومتابعة الدراسة. يبقى المؤقّت على هذا الجهاز.</small>`
  );
  tickClock();
}
async function studyAction(act, id) {
  switch (act) {
    case 'experiments':
      closeModal();
      return location.assign('experiments');
    case 'shield':
      closeModal();
      return location.assign('shield');
    case 'hand':
      closeModal();
      return location.assign('hand?camera=1');
    case 'biology':
      closeModal();
      return location.assign('biology');
    case 'molecules':
      if (!window.moleculeLab) throw Error('تعذّر تحميل المختبر. حدّث الصفحة للمحاولة مجدداً.');
      closeModal();
      return moleculeLab.open();
    case 'watchIntro':
      closeModal();
      return departmentFilm.replay();
    case 'practice':
      return startRound();
    case 'mistakes':
      return startRound(round.misses);
    case 'pick':
      if (round.choice !== null) return;
      round.choice = Number(id);
      if (round.choice !== round.bank[round.at][2]) round.misses.push(round.bank[round.at]);
      return questionView();
    case 'nextQuestion':
      round.at++;
      round.choice = null;
      return questionView();
    case 'cards':
      return openDeck();
    case 'flip':
      return drawCard(cardIndex, !reverseSide);
    case 'shuffleCards':
      deck = shuffleList(deck);
      return drawCard(0);
    case 'nextCard':
      return drawCard(cardIndex + 1);
    case 'prevCard':
      return drawCard(cardIndex - 1);
    case 'newCard':
      return cardForm();
    case 'editCard':
      return cardForm(deck[cardIndex]);
    case 'replyCard':
      return cardForm({ front: detailPost.body, back: detailPost.comments.find((c) => c._id === id).body });
    case 'removeCard': {
      const key = deck[cardIndex]._id;
      return confirmAction('حذف البطاقة', 'هل تريد حذف هذه البطاقة من حسابك؟', 'حذف', async () => {
        state.planner = await call('/campus/cards/' + key, 'DELETE');
        toast('تم حذف البطاقة');
      });
    }
    case 'timer':
      return showClock();
    case 'duration':
      if (!sessionClock.end) resetClock(Number(id));
      return showClock();
    case 'resetClock':
      resetClock(sessionClock.minutes);
      return showClock();
    case 'toggleClock':
      if (sessionClock.end) {
        sessionClock.left = remaining();
        sessionClock.end = 0;
      } else sessionClock.end = Date.now() + (sessionClock.left || sessionClock.minutes * 60000);
      saveClock();
      return showClock();
  }
}
