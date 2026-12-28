'use strict';
window.moleculeLab = (() => {
  if (typeof moleculeData === 'undefined' || typeof moleculeView === 'undefined') return null;
  const { molecules, elements } = moleculeData;
  let account = null;
  const linkId = () => {
    const key = new URLSearchParams(location.search).get('lab');
    return molecules.some((m) => m.id === key) && !location.hash ? key : '';
  };
  const tools = [
    ['spin', 'Play', 'الدوران'],
    ['labels', 'Eye', 'الرموز'],
    ['solid', 'Layers', 'التراصّ'],
    ['measure', 'ChartPie', 'الزاوية'],
    ['ruler', 'Target', 'قياس'],
  ];
  function open(id = 'h2o', onExit) {
    if ($('moleculeLab')) return;
    const last = document.activeElement;
    const key = 'molecules.v1.' + (account?.id || 'guest');
    const solved = new Set(
      (localGet(key) || '').split(',').filter((code) => molecules.some((m) => m.id === code))
    );
    const dialog = document.createElement('dialog');
    dialog.id = 'moleculeLab';
    dialog.setAttribute('aria-labelledby', 'mlTitle');
    const button = (name, ico, label) =>
      `<button type="button" data-view="${name}" title="${label}" aria-label="${label}">${icon(ico, 18)}</button>`;
    dialog.innerHTML = `<div class="ml-shell">
      <header class="ml-head">
        <h2 id="mlTitle">${icon('Atom', 27)} مختبر الجزيئات <bdi>3D</bdi></h2>
        <div><button class="ml-copy" type="button" id="mlCopy" aria-label="نسخ رابط الجزيء">${icon('Files', 17)}<span>نسخ الرابط</span></button>
        <button type="button" id="mlClose" autofocus aria-label="${onExit ? 'العودة للفيلم' : 'إغلاق المختبر'}">${onExit ? icon('ArrowLeft', 19) : icon('X', 20)}${onExit ? '<span>للفيلم</span>' : ''}</button></div>
      </header>
      <section class="ml-body">
        <div class="ml-view">
          <div class="ml-stage">
            <div class="ml-grid"></div><div class="ml-orbit"></div>
            <div class="ml-title"><h3 id="mlName"></h3><bdi dir="ltr" id="mlFormula"></bdi></div>
            <div class="ml-scale">${button('in', 'Plus', 'تكبير')}<button type="button" data-view="out" aria-label="تصغير" title="تصغير"><svg width="18" height="18" viewBox="0 0 20 20" aria-hidden="true"><path stroke="currentColor" stroke-linecap="round" stroke-width="2" d="M4 10H16"/></svg></button>${button('reset', 'RotateCcw', 'إعادة ضبط العرض')}</div>
            <canvas id="mlCanvas" tabindex="0" aria-describedby="mlHint" role="img"></canvas>
            <div id="mlHint" aria-live="polite"></div>
          </div>
          <div class="ml-tools">${tools.map(([mode, ico, label]) => `<button type="button" data-view="${mode}" aria-pressed="false">${icon(ico, 17)}${label}</button>`).join('')}</div>
          <div id="mlRuler" hidden></div>
        </div>
        <aside class="ml-side">
          <div class="ml-line"><h3>اختر جزيئاً</h3><span id="mlScore"></span></div>
          <div class="ml-search"><label>${icon('Search', 17)}<input type="search" id="mlSearch" dir="auto" enterkeyhint="search" placeholder="ابحث بالاسم أو الصيغة" aria-label="ابحث باسم الجزيء أو صيغته" autocomplete="off" /></label>
          <select id="mlGroup" aria-label="فئة الجزيئات"><option value="">الكل</option><option>أساسية</option><option>عضوية</option><option>حيوية</option><option>صغيرة</option></select></div>
          <div class="ml-list">${molecules.map((m) => `<button type="button" data-model="${m.id}" aria-label="${m.name} ${m.formula}" title="${m.name}"><canvas width="84" height="70" aria-hidden="true"></canvas><span><bdi dir="ltr">${m.formula}</bdi><small>${m.name}</small></span><i hidden>${icon('Check', 11)}</i></button>`).join('')}</div>
          <div class="ml-page"><button id="mlPrevPage" type="button" aria-label="الجزيئات السابقة">${icon('ChevronRight', 16)}</button>
          <span role="status" id="mlPage"></span><button id="mlNextPage" type="button" aria-label="الجزيئات التالية">${icon('ChevronLeft', 16)}</button></div>
          <div class="ml-tabs"><button type="button" id="mlInfo">${icon('BookOpen', 17)} استكشف</button><button type="button" id="mlTest">${icon('BrainCircuit', 18)} اختبر نفسك</button></div>
          <div id="mlContent"></div>
        </aside>
      </section>
      <div id="mlStatus" hidden role="status"></div>
    </div>`;
    document.body.append(dialog);
    const modelButtons = [...dialog.querySelectorAll('[data-model]')];
    modelButtons.forEach((el, i) => moleculeView.preview(el.querySelector('canvas'), molecules[i]));
    let model,
      view,
      testing = false,
      choice = -1,
      statusTimer,
      picked = -1;
    const info = $('mlContent');
    let page = 0,
      results = molecules;
    const batch = 6;
    function list(reveal = false) {
      if (reveal) {
        if (!results.includes(model)) {
          $('mlSearch').value = '';
          $('mlGroup').value = '';
          results = molecules;
        }
        page = Math.floor(results.indexOf(model) / batch);
      }
      const start = page * batch,
        rows = results.slice(start, start + batch);
      modelButtons.forEach((el, i) => {
        const rank = rows.indexOf(molecules[i]);
        el.hidden = rank < 0;
        el.style.order = rank;
      });
      $('mlPrevPage').disabled = !page;
      $('mlNextPage').disabled = start + batch >= results.length;
      $('mlPage').textContent = rows.length
        ? `${start + 1} – ${start + rows.length} من ${results.length}`
        : 'لا توجد نتائج';
    }
    function filter() {
      results = moleculeData.find($('mlSearch').value.trim(), $('mlGroup').value);
      page = 0;
      list();
    }
    $('mlSearch').oninput = filter;
    $('mlGroup').onchange = filter;
    $('mlSearch').onkeydown = (e) => {
      if (e.key === 'Enter' && results.length) {
        e.preventDefault();
        e.target.blur();
        choose(results[0]);
      }
      if (e.key === 'Escape' && e.target.value) {
        e.preventDefault();
        e.target.value = '';
        filter();
      }
    };
    $('mlPrevPage').onclick = () => {
      if (page > 0) {
        page--;
        list();
      }
    };
    $('mlNextPage').onclick = () => {
      if ((page + 1) * batch < results.length) {
        page++;
        list();
      }
    };
    function refreshScore() {
      $('mlScore').innerHTML = `${icon('Award', 16)} أتقنت ${solved.size} من ${molecules.length}`;
      for (const el of modelButtons) el.querySelector('i').hidden = !solved.has(el.dataset.model);
    }
    function updateView(pose) {
      for (const el of dialog.querySelectorAll('.ml-tools button')) {
        const k = el.dataset.view;
        if (k === 'spin' && el.getAttribute('aria-pressed') !== String(pose.spin))
          el.innerHTML = icon(pose.spin ? 'Pause' : 'Play', 17) + 'الدوران';
        el.setAttribute('aria-pressed', pose[k]);
      }
      dialog.querySelector('[data-view="in"]').disabled = pose.zoom >= 2.75;
      dialog.querySelector('[data-view="out"]').disabled = pose.zoom <= 0.65;
      picked = pose.selected;
      const symbol = model.atoms[picked]?.[0];
      const sequence = pose.points.map((i) => model.atoms[i][0] + (i + 1)).join(' – ');
      const reading = moleculeData.measure(model, pose.points);
      const text = pose.ruler
        ? reading
          ? 'تقريباً  ⁦' +
            sequence +
            '   ' +
            reading +
            '⁩' +
            (pose.points.length === 2 && model.atoms.length > 2 ? ' · أضف ثالثة للزاوية' : '')
          : pose.points.length
            ? 'اختر الذرّة الثانية'
            : 'اختر ذرّتين للمسافة أو ثلاثاً للزاوية'
        : symbol
          ? `${elements[symbol].name} · ${symbol} · العدد الذرّي ${elements[symbol].number}`
          : pose.measure
            ? 'الزاوية بين الرابطتين عند الذرّة المركزية'
            : pose.solid
              ? 'تمثيل تقريبي لتراصّ الذرّات'
              : 'اسحب للتدوير أو اضغط على ذرّة';
      if ($('mlHint').textContent !== text) $('mlHint').textContent = text;
      const controls = $('mlRuler');
      if (controls) {
        controls.hidden = !pose.ruler;
        for (const el of controls.querySelectorAll('[data-point]'))
          el.setAttribute('aria-pressed', pose.points.includes(Number(el.dataset.point)));
      }
      for (const el of info.querySelectorAll('[data-atom]'))
        el.setAttribute('aria-pressed', el.dataset.atom === symbol);
    }
    function render() {
      $('mlInfo').setAttribute('aria-pressed', !testing);
      $('mlTest').setAttribute('aria-pressed', testing);
      if (!testing) {
        const symbols = [...new Set(model.atoms.map((a) => a[0]))];
        info.innerHTML = `<div class="ml-line ml-kind"><b>${model.shape}</b><span dir="ltr">${model.angle ? model.angle + '°' : model.atoms.length === 2 ? ['', 'رابطة أحادية', 'رابطة مزدوجة', 'رابطة ثلاثية'][model.bonds[0][2]] : model.english}</span></div>
        <div class="ml-facts"><span>الذرّات · ${model.atoms.length}</span><span>أزواج مرتبطة · ${model.bonds.length}</span><bdi dir="ltr" title="الكتلة المولية التقريبية">${model.mass} g/mol</bdi></div>
         <p>${model.note}</p><div class="ml-legend">${symbols.map((s) => `<button type="button" data-atom="${s}" aria-pressed="${s === model.atoms[picked]?.[0]}"><i style="background:${elements[s].color}"></i>${elements[s].name} <bdi>${s} × ${model.atoms.filter((a) => a[0] === s).length}</bdi></button>`).join('')}</div>`;
        return;
      }
      const answered = choice !== -1,
        correct = choice === model.correct;
      const complete = solved.size === molecules.length;
      info.innerHTML = `<h3 class="ml-question">${model.question}</h3>
      <div class="ml-answers">${model.answers.map((value, i) => `<button type="button" data-answer="${i}" ${answered ? 'disabled' : ''} class="${answered && i === model.correct ? 'ml-yes' : i === choice ? 'ml-no' : ''}"><bdi>${value}</bdi></button>`).join('')}</div>
      <div role="status">${answered ? `<p class="ml-reason"><b>${correct ? (complete ? 'أتممت كلّ الجزيئات!' : 'إجابة صحيحة!') : 'الصحيح ' + model.answers[model.correct] + '.'}</b> ${model.why}</p>` : ''}</div>
      ${
        answered
          ? `<div class="ml-follow"><button id="mlNext" type="button">${!correct ? 'جرّب مرّة أخرى' : complete ? 'ابدأ جولة جديدة' : 'السؤال التالي'} ${icon(!correct || complete ? 'RotateCcw' : 'ArrowLeft', 16)}</button>
      ${account ? `<button type="button" id="mlSave">${icon('BookmarkPlus', 17)} لبطاقاتي</button>` : ''}</div>`
          : ''
      }`;
    }
    function choose(next, keepQuiz = false) {
      model = next;
      list(true);
      $('mlRuler').innerHTML =
        `<p>اختر الذرّات بالترتيب. الذرّة الثانية هي رأس الزاوية.</p><div dir="ltr">${model.atoms.map(([s], i) => `<button type="button" data-point="${i}">${s}${i + 1}</button>`).join('')}</div>`;
      choice = -1;
      testing = keepQuiz;
      for (const el of modelButtons) el.setAttribute('aria-pressed', el.dataset.model === model.id);
      $('mlName').textContent = model.name;
      $('mlFormula').textContent = model.formula;
      $('mlCanvas').setAttribute(
        'aria-label',
        `نموذج ثلاثي الأبعاد لجزيء ${model.name}، ${model.formula}. استخدم الأسهم للتدوير وعلامتي الجمع والطرح للتكبير والتصغير.`
      );
      dialog.querySelector('[data-view="measure"]').hidden = !model.angle;
      if (view) view.reset(model);
      else view = moleculeView.mount($('mlCanvas'), model, updateView);
      refreshScore();
      render();
    }
    function status(message, link) {
      const box = $('mlStatus');
      clearTimeout(statusTimer);
      box.hidden = false;
      box.textContent = message;
      if (link) {
        const input = document.createElement('input');
        input.readOnly = true;
        input.dir = 'ltr';
        input.value = link;
        input.setAttribute('aria-label', 'رابط الجزيء');
        box.append(input);
        input.select();
      }
      statusTimer = setTimeout(() => (box.hidden = true), link ? 9000 : 2600);
    }
    $('mlCopy').onclick = async () => {
      const url = new URL('./', location.href);
      url.searchParams.set('lab', model.id);
      try {
        await navigator.clipboard.writeText(url.href);
        if (dialog.open) status('نُسخ رابط الجزيء');
      } catch {
        if (dialog.open) status('انسخ الرابط لمشاركته', url.href);
      }
    };
    $('mlClose').onclick = () => dialog.close();
    $('mlInfo').onclick = () => {
      testing = false;
      render();
    };
    $('mlTest').onclick = () => {
      testing = true;
      render();
    };
    dialog.onclick = async (e) => {
      const el = e.target.closest('button');
      if (!el || el.disabled) return;
      const { view: action, model: code, atom, answer } = el.dataset;
      if (action) return view.toggle(action);
      if (el.dataset.point !== undefined) return view.select(Number(el.dataset.point));
      if (code)
        return choose(
          molecules.find((m) => m.id === code),
          testing
        );
      if (atom)
        return view.select(
          model.atoms[picked]?.[0] === atom ? -1 : model.atoms.findIndex((a) => a[0] === atom)
        );
      if (answer !== undefined && choice === -1) {
        choice = Number(answer);
        if (choice === model.correct) {
          solved.add(model.id);
          localSet(key, [...solved].join(','));
          refreshScore();
        }
        render();
        $('mlNext').focus({ preventScroll: true });
        if ($('mlNext').getBoundingClientRect().bottom > dialog.getBoundingClientRect().bottom - 4)
          $('mlNext').scrollIntoView({ block: 'nearest' });
      }
      if (el.id === 'mlNext') {
        if (choice !== model.correct) {
          choice = -1;
          render();
        } else {
          if (solved.size === molecules.length) {
            solved.clear();
            localSet(key, '');
          }
          const index = molecules.indexOf(model) + 1;
          const next = [...molecules.slice(index), ...molecules.slice(0, index)].find(
            (m) => !solved.has(m.id)
          );
          choose(next, true);
        }
        info.querySelector('button').focus({ preventScroll: true });
      }
      if (el.id === 'mlSave' && account) {
        el.disabled = true;
        try {
          const message = await account.save({
            front: model.question,
            back: model.answers[model.correct] + '\n' + model.why,
          });
          if (dialog.open) status(message);
        } catch (err) {
          if (dialog.open) status(err.message);
        } finally {
          el.disabled = false;
        }
      }
    };
    dialog.onclose = () => {
      clearTimeout(statusTimer);
      view.destroy();
      dialog.remove();
      if (linkId()) {
        const clean = new URL(location.href);
        clean.searchParams.delete('lab');
        history.replaceState(history.state, '', clean.href);
      }
      if (last?.isConnected) last.focus({ preventScroll: true });
      onExit?.();
    };
    dialog.showModal();
    choose(molecules.find((m) => m.id === id) || molecules[0]);
  }
  return {
    open,
    linkId,
    connect(profile) {
      account = profile;
    },
  };
})();
