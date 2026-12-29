'use strict';
(() => {
  initUI();
  document.querySelector('meta[name=theme-color]').content = '#07171d';
  const { subjects } = ShieldBank;
  const { Game, readSave, waveNames } = ShieldGame;
  const scene = ShieldFlight,
    panel = $('panel'),
    shell = $('shell'),
    fleet = $('fleet');
  const num = (n) => String(n).replace(/\d/g, (c) => '٠١٢٣٤٥٦٧٨٩'[Number(c)]);
  const subject = $('subject');
  const accountKey = (id) => 'shield.1.' + (id || 'guest');
  const context = { id: null, known: false, cards: new Set() };
  let game = new Game(readSave(null)),
    storage = null,
    mode = 'battle',
    sound = false,
    panelName = '',
    pending = null,
    frameId,
    last = 0,
    seconds = -1;
  const ids = Array.from({ length: 3 }, (_, i) => i);
  const flash = (q) => ({ front: q.ask, back: q.answer + ' — ' + q.why });
  const missCount = () => game.saved.wrong.length;
  function loadProfile() {
    storage = context.known ? accountKey(context.id) : null;
    game = new Game(readSave(storage ? localGet(storage) : null));
    syncHome();
  }
  function persist() {
    if (!storage) return;
    const json = JSON.stringify(game.saved);
    localSet(storage, json);
    if (localGet(storage) !== json) storage = null;
  }
  function syncHome() {
    const battle = mode === 'battle';
    $('details').textContent = battle
      ? '٣ موجات · هجومان سريعان · مواجهة الزعيم'
      : '٩ أسئلة · بدون مؤقّت أو خسارة الدرع';
    $('best').hidden = !battle;
    $('bestValue').textContent = num(game.saved.best[subject.value] || 0);
    $('start').querySelector('span').textContent = battle ? 'ابدأ المعركة' : 'ابدأ التدريب';
    for (const button of document.querySelectorAll('[data-mode]'))
      button.setAttribute('aria-pressed', button.dataset.mode === mode);
    $('review').hidden = !missCount();
    $('review').innerHTML = icon('BookMarked', 18) + 'مراجعة أخطائي (' + num(missCount()) + ')';
  }
  async function account() {
    try {
      const data = await api('/auth/me');
      context.id = data.user.id;
      context.known = true;
    } catch (error) {
      context.known = error.status === 401;
    }
    if (game.phase === 'home') loadProfile();
    else if (!storage && context.known) {
      storage = accountKey(context.id);
      const prev = readSave(localGet(storage));
      game.saved = prev;
      for (const { q, ok } of game.log) {
        if (ok) prev.wrong = prev.wrong.filter((id) => id !== q.id);
        else if (!prev.wrong.includes(q.id)) prev.wrong.push(q.id);
      }
      if (game.phase === 'end' && game.battle)
        prev.best[game.subject] = Math.max(game.score, prev.best[game.subject]);
      persist();
    }
  }
  function toggleSound(on) {
    sound = scene.enable(on);
    $('sound').setAttribute('aria-pressed', sound);
    $('sound').title = sound ? 'كتم الصوت' : 'تفعيل الصوت';
    if (on && !sound) $('sound').title = 'تعذّر تشغيل الصوت في هذا المتصفّح';
    if (sound) scene.effect('lock');
  }
  function close() {
    if (panel.open) panel.close();
    panelName = '';
  }
  const action = (id, label, ico, main = false) =>
    '<button type="button" class="' +
    (main ? 'gold' : 'flat') +
    '" data-do="' +
    id +
    '">' +
    icon(ico, 18) +
    label +
    '</button>';
  const homeAction = () => action('home', 'قائمة المهمّات', 'Grid2X2');
  function dialog(name, title, symbol, text, actions, bad = false) {
    close();
    panelName = name;
    panel.innerHTML =
      '<h2 id="panelTitle" class="' +
      (bad ? 'bad' : '') +
      '"><span class="dialogIcon">' +
      icon(symbol, 24) +
      '</span>' +
      title +
      '</h2>' +
      text +
      '<div class="panelActions">' +
      actions +
      '</div>';
    panel.showModal();
    panel.scrollTop = 0;
    panel.querySelector('.gold')?.focus({ preventScroll: true });
  }
  function help() {
    dialog(
      'help',
      'كيف ألعب؟',
      'CircleHelp',
      '<p><b>١. اقرأ السؤال</b> واضغط المسيّرة أو الإجابة تحتها. يمكنك استخدام الأرقام 1 و2 و3 على الكمبيوتر.</p>' +
        '<p><b>٢. احمِ الدرع.</b> كل خطأ أو انتهاء للوقت يكلّفك جزءًا من الدرع. لديك ٣ أجزاء. كل إجابة صحيحة تساوي ١٠٠ نقطة على الأقل.</p>' +
        '<p><b>٣. استخدم الرادار</b> لاستبعاد جواب. يعود بعد ٣ إجابات صحيحة متتالية أو اعتراض الهجوم كاملًا.</p>' +
        '<p><b>٤. تصدّ للهجوم السريع</b> بلمس ٤ مسيّرات متحرّكة. تحصل على ٢٥ نقطة لكل اعتراض، وتستعيد جزءًا من الدرع إذا اعترضتها كلّها.</p>' +
        '<p><b>٥. جمّد الوقت.</b> كلّ إجابتين صحيحتين متتاليتين تشحنان قدرة واحدة. اضغط زرّ الساعة الرملية أو حرف F لإيقاف العدّاد وحركة الأهداف ٦ ثوانٍ.</p>' +
        '<p><b>٦. واجه الزعيم.</b> في الموجة الأخيرة اختر الجواب تحت أحد محرّكاته الثلاثة. تحتاج إلى ثلاث إجابات صحيحة. إذا أخطأت وبقي جزء من درعك ستحصل على سؤال تعويضي.</p>' +
        '<p>اسحب المجسّم في القائمة لتدويره. استخدم زرّ العرض للتبديل بين المجسّمات والعرض الخفيف في أيّ وقت.</p>' +
        '<p>في التدريب ومراجعة الأخطاء لا يوجد مؤقّت أو هجوم سريع. تتوقّف المعركة عند مغادرة الشاشة.</p>' +
        '<p class="footnote">النتائج للتدريب فقط. تُحفظ أفضل نتيجة وأخطاء المراجعة على هذا المتصفّح.</p>',
      action('dismiss', 'فهمت', 'Check', true)
    );
  }
  function pause() {
    if (!['question', 'raid'].includes(game.phase) || game.paused || panel.open) return;
    game.paused = true;
    dialog(
      'pause',
      'إيقاف مؤقّت',
      'Pause',
      '<p>يمكنك المتابعة من نفس المكان. العودة إلى القائمة تنهي الجولة الحالية.</p>',
      action('resume', 'متابعة', 'Play', true) + homeAction()
    );
  }
  function resume() {
    close();
    game.paused = false;
    last = performance.now();
    run();
  }
  function hud() {
    $('bossBar').hidden = !game.boss;
    shell.dataset.bossLeft = String(3 - game.bossHits);
    Array.from($('bossBar').querySelectorAll('span')).forEach((el, i) =>
      el.classList.toggle('down', i < game.bossHits)
    );
    $('bossBar').setAttribute('aria-label', 'درع الزعيم ' + num(3 - game.bossHits) + ' من ٣');
    $('healthWrap').hidden = !game.battle;
    $('health').setAttribute('aria-label', 'درع القاعدة ' + num(game.armor) + ' من ٣');
    for (const [i, cell] of [...$('health').children].entries())
      cell.classList.toggle('down', i >= game.armor);
    $('score').textContent = num(game.score);
    $('modeName').textContent = game.battle
      ? 'الموجة ' + num(game.wave + 1) + ' من ٣'
      : game.mode === 'review'
        ? 'مراجعة الأخطاء'
        : 'التدريب';
    $('questionCount').textContent =
      game.phase === 'raid'
        ? 'هجوم سريع'
        : game.boss
          ? 'إصابات ' + num(game.bossHits) + ' من ٣'
          : 'سؤال ' + num(game.index + 1) + ' من ' + num(game.deck.length);
    charge();
  }
  function charge() {
    const btn = $('freeze');
    const n = Math.ceil(game.frozen);
    const name = n ? 'متجمّد ' + num(n) + ' ث' : game.charge ? 'تجميد ٦ ث' : 'تجميد الوقت';
    const active = ['raid', 'question'].includes(game.phase);
    btn.hidden = !game.battle;
    btn.disabled = !game.charge || !!n || !active;
    btn.querySelector('span').textContent = name;
    btn.title = game.charge ? 'أوقف العدّاد والأهداف ٦ ثوانٍ' : 'تُشحن بعد إجابتين صحيحتين متتاليتين';
    scene.freeze(!!n);
  }
  function freeze() {
    if (!game.useCharge()) return;
    charge();
    scene.effect('ready');
  }
  function clock() {
    $('life').hidden = !game.battle;
    $('clock').hidden = !game.battle;
    if (game.battle) {
      const t = Math.ceil(game.remaining);
      if (t !== seconds) {
        $('seconds').textContent = num(t) + ' ث';
        seconds = t;
      }
      $('life').firstElementChild.style.transform =
        'scaleX(' + Math.max(0, game.remaining / game.limit) + ')';
      $('order').classList.toggle('urgent', t <= 5);
    } else $('order').classList.remove('urgent');
  }
  function cancel() {
    cancelAnimationFrame(frameId);
    frameId = 0;
    last = 0;
    pending = null;
  }
  function home() {
    close();
    cancel();
    game.phase = 'home';
    game.paused = false;
    $('lobby').hidden = false;
    $('game').hidden = true;
    $('pause').hidden = true;
    $('help').hidden = false;
    $('return').hidden = false;
    $('return').href = './';
    $('return').querySelector('span').textContent = 'المنصّة';
    $('return').setAttribute('aria-label', 'العودة للمنصّة');
    shell.dataset.scene = 'home';
    shell.dataset.wave = 0;
    shell.classList.remove('raid');
    scene.home();
    syncHome();
    window.scrollTo(0, 0);
  }
  function start(kind) {
    if (!game.start(subject.value, kind)) return;
    close();
    cancel();
    $('lobby').hidden = true;
    $('game').hidden = false;
    $('pause').hidden = false;
    $('pause').disabled = false;
    $('help').hidden = true;
    $('return').querySelector('span').textContent = 'القائمة';
    $('return').setAttribute('aria-label', 'قائمة المهمّات');
    shell.dataset.scene = 'game';
    window.scrollTo(0, 0);
    scene.effect('ready');
    question();
  }
  function question() {
    close();
    cancel();
    seconds = -1;
    shell.dataset.wave = game.wave;
    shell.classList.remove('raid');
    $('topic').textContent =
      subjects[game.topic.subject] + (game.battle ? ' · ' + waveNames[game.wave] : '');
    $('question').textContent = game.topic.ask;
    $('tip').textContent = game.boss
      ? 'اختر المحرّك الذي يحمل الجواب الصحيح'
      : game.streak >= 2
        ? 'سلسلة صحيحة × ' + num(game.streak)
        : 'اضغط المسيّرة ذات الإجابة الصحيحة';
    $('radar').hidden = false;
    $('radar').disabled = !game.radar;
    $('radar').querySelector('span').textContent = game.radar ? 'استبعاد جواب' : 'الرادار يُشحن';
    hud();
    clock();
    scene.prepare(game.options, game.boss, game.bossHits);
    $('question').focus({ preventScroll: true });
    run();
  }
  function assist() {
    if (!game.hideOne()) return;
    const el = fleet.children[game.hiddenIndex];
    el.classList.add('omit');
    ShieldWorld.refresh();
    el.disabled = true;
    scene.effect('lock');
    $('radar').disabled = true;
    $('radar').querySelector('span').textContent = 'الرادار يُشحن';
    $('tip').textContent = 'بقي هدفان، اختر الجواب الصحيح';
  }
  function after(seconds, fn) {
    pending = { seconds, fn };
    run();
  }
  function reveal() {
    persist();
    hud();
    clock();
    const result = game.log.at(-1);
    for (const [i, el] of [...fleet.children].entries()) {
      el.disabled = true;
      if (i === result.index) el.classList.add('selected');
      if (i === game.right) el.classList.add('locked');
      if (i === result.index && !result.ok) el.classList.add('lost');
    }
    $('pause').disabled = true;
    $('radar').disabled = true;
    if (result.index === -1) scene.damage();
    else scene.shoot(fleet.children[result.index], result.ok);
    $('tip').textContent = result.ok
      ? 'تمّ الاعتراض!'
      : result.picked === null
        ? 'انتهى الوقت'
        : 'الهدف غير صحيح';
    after(game.boss && game.bossHits === 3 ? 1.14 : 0.83, feedback);
  }
  function answer(i) {
    if (game.answer(i)) reveal();
  }
  function chip(name, value, tone = '') {
    return (
      '<div class="' +
      tone +
      '">' +
      name +
      '<strong><bdi dir="auto">' +
      esc(value) +
      '</bdi></strong></div>'
    );
  }
  function feedback() {
    const { q, ok, picked, earned } = game.log.at(-1),
      lastQ = !game.armor || game.index === game.deck.length - 1;
    const correct =
      '<div class="explain"><strong>الإجابة الصحيحة <bdi dir="auto">' +
      esc(q.answer) +
      '</bdi></strong><p class="why">' +
      esc(q.why) +
      '</p></div>';
    let note = ok
      ? 'حصلت على ' + num(earned) + ' نقطة'
      : (game.battle ? 'فقدت جزءًا من الدرع · ' : '') + 'أُضيف السؤال لمراجعة الأخطاء';
    if (game.boss) {
      if (ok) note += game.bossHits === 3 ? ' · سقط الزعيم!' : ' · إصابة ' + num(game.bossHits) + ' من ٣';
      else if (game.armor) note += ' · لديك سؤال تعويضي';
    }
    const next = lastQ
      ? 'عرض النتيجة'
      : game.boss && !ok
        ? 'سؤال التعويض'
        : game.battle && !game.boss && (game.index + 1) % 3 === 0
          ? 'استعدّ للهجوم'
          : 'السؤال التالي';
    const save = context.id
      ? '<button type="button" data-do="card" class="save">' +
        icon('BookmarkPlus', 17) +
        'حفظ الشرح في بطاقاتي</button>'
      : '';
    dialog(
      'feedback',
      ok ? 'اعتراض ناجح' : picked === null ? 'انتهى الوقت' : 'إجابة غير صحيحة',
      ok ? 'CircleCheck' : 'ShieldAlert',
      '<div class="sub">' +
        note +
        '</div><h3>' +
        esc(q.ask) +
        '</h3>' +
        (!ok && picked !== null ? '<p>إجابتك <bdi dir="auto">' + esc(picked) + '</bdi></p>' : '') +
        correct +
        save,
      action('advance', next, 'ArrowLeft', true) + homeAction(),
      !ok
    );
  }
  async function saveCard(btn) {
    const q = game.topic,
      payload = flash(q),
      id = context.id;
    if (!id || btn.disabled) return;
    btn.disabled = true;
    btn.textContent = 'جارٍ الحفظ…';
    try {
      if (!context.cards.has(q.id)) {
        const planner = await api('/campus/planner');
        if (!planner.cards?.some((c) => c.front === payload.front && c.back === payload.back)) {
          await api('/campus/cards', 'POST', payload);
        }
        context.cards.add(q.id);
      }
      btn.textContent = 'محفوظة في بطاقاتي ✓';
    } catch {
      btn.disabled = false;
      btn.textContent = 'تعذّر الحفظ، اضغط للمحاولة مجددًا';
    }
  }
  function advance() {
    if (game.phase !== 'feedback') return;
    game.advance();
    $('pause').disabled = false;
    if (game.phase === 'end') return end();
    if (game.phase === 'intermission') {
      const t = (game.wave === 0 ? 10 : 8) + (game.boost ? 3 : 0);
      dialog(
        'intermission',
        'هجوم سريع',
        'Target',
        '<p class="sub">قبل الموجة ' +
          num(game.wave + 2) +
          ' · ' +
          waveNames[game.wave + 1] +
          '</p><h3>اعترض ٤ مسيّرات خلال ' +
          num(t) +
          (t > 10 ? ' ثانية' : ' ثوانٍ') +
          '</h3>' +
          '<p>اضغط كلّ مسيّرة تظهر أو استخدم مفتاح المسافة. إسقاط الأربع يعيد شحن الرادار ويصلح جزءًا من الدرع. لا تخسر الدرع إن أفلتت إحداها.</p>' +
          (game.boost ? '<p class="sub">أجوبتك الصحيحة منحتك ٣ ثوانٍ إضافية!</p>' : ''),
        action('launch', 'ابدأ الاعتراض', 'Target', true) + homeAction()
      );
    } else question();
  }
  function launch() {
    if (game.phase !== 'intermission') return;
    game.launch();
    close();
    cancel();
    shell.classList.add('raid');
    $('topic').textContent = 'هجوم سريع';
    $('question').textContent = 'اضغط المسيّرات المتحرّكة لاعتراضها';
    $('radar').hidden = true;
    $('tip').textContent = '٠ من ٤';
    hud();
    clock();
    scene.clear();
    scene.incoming(0);
    scene.effect('ready');
    $('question').focus({ preventScroll: true });
    run();
  }
  function strike(el) {
    if (!el || el.disabled || pending || !game.strike()) return;
    el.disabled = true;
    scene.shoot(el, true);
    $('tip').textContent = 'اعتراض ' + num(game.hits) + ' من ٤';
    hud();
    if (game.phase === 'secured') after(0.68, secured);
    else after(0.32, () => scene.incoming(game.hits));
  }
  function secured() {
    const full = game.hits === 4;
    hud();
    dialog(
      'secured',
      full ? 'تمّ صدّ الهجوم' : 'انتهى الهجوم',
      'ShieldCheck',
      '<div class="chips">' +
        chip('المسيّرات', num(game.hits) + ' من ٤') +
        chip('نقاط الهجوم', num(game.hits * 25), 'right') +
        chip('الدرع', num(game.armor) + ' من ٣') +
        '</div>' +
        (game.wave === 1
          ? '<h3>الزعيم يقترب!</h3><p>اضغط المحرّك فوق الإجابة الصحيحة. ثلاث إصابات تسقط الزعيم. أيّ خطأ يكلّفك جزءًا من درعك.</p>'
          : '') +
        '<p>' +
        (full ? 'شُحن الرادار وصدَدتَ كلّ المسيّرات.' : 'احتفظت بدرعك. استعدّ للموجة التالية.') +
        '</p>',
      action(
        'nextWave',
        'الموجة ' + num(game.wave + 2) + ' · ' + waveNames[game.wave + 1],
        'ArrowLeft',
        true
      ) + homeAction()
    );
  }
  function end() {
    cancel();
    persist();
    const victory = game.win;
    const title = game.battle
      ? victory
        ? 'نجحت في حماية المختبر'
        : 'نفد درع القاعدة'
      : game.mode === 'review'
        ? 'انتهت المراجعة'
        : 'اكتمل التدريب';
    const log = game.log
      .map(
        ({ q, ok, picked }) =>
          '<details><summary>' +
          (ok ? '✓ ' : '✕ ') +
          esc(q.ask) +
          '</summary><p>' +
          (ok ? '' : 'إجابتك <bdi>' + esc(picked ?? 'انتهى الوقت') + '</bdi><br>') +
          'الصحيح <bdi>' +
          esc(q.answer) +
          '</bdi></p><p>' +
          esc(q.why) +
          '</p></details>'
      )
      .join('');
    dialog(
      'end',
      title,
      victory ? 'Award' : 'ShieldAlert',
      '<div class="chips">' +
        chip('النقاط', num(game.score)) +
        chip('إجابات صحيحة', num(game.correct) + ' من ' + num(game.log.length), 'right') +
        chip('الدقّة', num(Math.round((game.correct / game.log.length) * 100)) + '%') +
        '</div>' +
        (game.record ? '<div class="sub">أفضل نتيجة جديدة في ' + subjects[game.subject] + '</div>' : '') +
        '<details class="log"><summary>مراجعة الأسئلة مع الشرح (' +
        num(game.log.length) +
        ')</summary>' +
        log +
        '</details>' +
        '<p class="footnote">هذه الجولة لا تؤثّر في درجاتك.' +
        (storage ? ' يحفظ المتصفّح أخطاء المراجعة وأفضل نقاط المعركة.' : ' الحفظ المحلي غير متاح حاليًا.') +
        '</p>',
      (missCount() ? action('review', 'راجع أخطائي (' + num(missCount()) + ')', 'BookMarked', true) : '') +
        action('again', game.mode === 'review' ? 'تدريب جديد' : 'إعادة اللعب', 'RotateCcw', !missCount()) +
        homeAction(),
      !victory
    );
  }
  function run() {
    if (!frameId && !panel.open && !game.paused) frameId = requestAnimationFrame(loop);
  }
  function loop(now) {
    frameId = 0;
    if (game.paused || game.phase === 'home' || panel.open || document.hidden) return;
    const elapsed = last ? Math.max(0, (now - last) / 1000) : 0;
    last = now;
    const dt = Math.min(elapsed, 0.1);
    if (game.phase === 'question' || game.phase === 'raid') {
      const phase = game.phase;
      const active = Math.ceil(game.frozen);
      game.tick(elapsed);
      if (active !== Math.ceil(game.frozen)) charge();
      clock();
      if (phase === 'question' && game.phase === 'feedback') reveal();
      else if (phase === 'raid' && game.phase === 'secured') {
        pending = null;
        after(0.45, secured);
      }
    }
    scene.advance(dt);
    if (pending) {
      pending.seconds -= dt;
      if (pending.seconds <= 0) {
        const fn = pending.fn;
        pending = null;
        fn();
      }
    }
    run();
  }
  panel.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-do]');
    if (!btn || btn.disabled) return;
    switch (btn.dataset.do) {
      case 'home':
        return home();
      case 'dismiss':
        return close();
      case 'resume':
        return resume();
      case 'advance':
        return advance();
      case 'card':
        return saveCard(btn);
      case 'launch':
        return launch();
      case 'nextWave':
        if (game.phase === 'secured') {
          game.nextWave();
          question();
        }
        return;
      case 'review':
        return start('review');
      case 'again':
        return start(game.mode === 'review' ? 'training' : game.mode);
    }
  });
  panel.addEventListener('cancel', (e) => {
    e.preventDefault();
    if (panelName === 'pause') resume();
    else if (panelName === 'help') close();
    else if (panelName === 'end') home();
  });
  document.addEventListener('keydown', (e) => {
    if (panel.open || game.phase === 'home' || e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.key === 'Escape') {
      e.preventDefault();
      pause();
      return;
    }
    if (e.code === 'KeyF') {
      e.preventDefault();
      freeze();
      return;
    }
    const key = Number(e.key.replace(/[١٢٣]/g, (c) => '١٢٣'.indexOf(c) + 1));
    if (ids.includes(key - 1) && game.phase === 'question') {
      e.preventDefault();
      answer(key - 1);
    }
    if (e.code === 'Space' && game.phase === 'raid' && !e.target.closest('button,a')) {
      e.preventDefault();
      strike(fleet.firstElementChild);
    }
  });
  function background() {
    if (!panel.open && game.phase !== 'home') {
      pause();
      cancelAnimationFrame(frameId);
      frameId = 0;
      last = 0;
    }
  }
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) background();
    else if (game.phase !== 'home') run();
  });
  window.addEventListener('pagehide', background);
  window.addEventListener('pageshow', () => {
    if (game.phase !== 'home') run();
  });
  $('return').onclick = (e) => {
    if (game.phase !== 'home') {
      e.preventDefault();
      pause();
    }
  };
  $('sound').onclick = () => toggleSound(!sound);
  $('pause').onclick = pause;
  $('help').onclick = help;
  for (const b of document.querySelectorAll('[data-mode]'))
    b.onclick = () => {
      mode = b.dataset.mode;
      syncHome();
    };
  $('start').onclick = () => start(mode);
  $('review').onclick = () => start('review');
  $('radar').onclick = assist;
  $('freeze').onclick = freeze;
  fleet.onclick = (e) => {
    const btn = scene.pick(e);
    if (!btn || btn.disabled) return;
    if (game.phase === 'question') answer(Number(btn.dataset.index));
    else if (game.phase === 'raid') strike(btn);
  };
  for (const [key, name] of Object.entries(subjects)) if (key !== 'mix') subject.add(new Option(name, key));
  subject.onchange = syncHome;
  syncHome();
  account();
})();
