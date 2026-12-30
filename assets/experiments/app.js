'use strict';
(() => {
  initUI();
  const { cases, materials, resolve, parse, matches } = LabCatalog;
  const input = $('request'),
    picker = $('picker'),
    stage = $('stage'),
    screen = $('screen'),
    seek = $('seek'),
    video = $('backup');
  const arabic = (n) => String(n).replace(/\d/g, (i) => '٠١٢٣٤٥٦٧٨٩'[Number(i)]);
  const src = (c) => 'assets/experiments/' + c.id + '.mp4';
  const sourceGroups = [
    [
      'layers salad',
      'https://www.acs.org/content/dam/acsorg/education/outreach/activities/three-layer-float/three-layer-float-home.pdf#page=3',
    ],
    [
      'fizz',
      'https://www.acs.org/education/whatischemistry/adventures-in-chemistry/experiments/gas-sudsation.html',
    ],
    [
      'rose teal indicator',
      'https://www.acs.org/content/dam/acsorg/education/k-8/inquiry-in-action/fifth-grade/g5-l3.4-reading.pdf#page=1',
    ],
    ['brine', 'https://www.acs.org/middleschoolchemistry/lessonplans/chapter5/lesson3.html'],
    [
      'diffusion drops spectrum',
      'https://www.acs.org/content/dam/acsorg/education/k-8/inquiry-in-action/second-grade/g2-l2.1-bkgd.pdf#page=2',
    ],
    ['settle filter', 'https://www.nku.edu/~sieveb1/demos/sandsaltsep/sandsaltsep_concepts.pdf#page=1'],
    [
      'syrup crystals',
      'https://www.acs.org/content/dam/acsorg/msc/downloads/chapter-5/lesson-4/ch5-l4-lesson-plan.pdf#page=1',
    ],
    [
      'citrus',
      'https://news.chapman.edu/2010/10/15/chapman-university-students-deliver-fizzy-fun-at-local-zoo/',
    ],
    ['curds', 'https://extension.msstate.edu/publications/experiments-food-science-laboratory-manual'],
    [
      'dressing',
      'https://www.acs.org/content/dam/acsorg/msc/downloads/chapter-5/lesson-7/ch5-l7-activity-sheet-answers.pdf#page=2',
    ],
    ['suspension', 'https://www.open.edu/openlearncreate/mod/oucontent/view.php?id=160727&section=1.5'],
    [
      'floating',
      'https://www.acs.org/content/dam/acsorg/education/k-8/inquiry-in-action/second-grade/g2-l5.1-bkgd.pdf#page=2',
    ],
    [
      'white',
      'https://www.acs.org/content/dam/acsorg/education/k-8/inquiry-in-action/fifth-grade/g5-l3.2-ngss.pdf#page=1',
    ],
  ];
  const $btn = (el, name, title) => {
    el.innerHTML = icon(name, 19);
    el.title = title;
    el.setAttribute('aria-label', title);
  };
  function theme() {
    const dark = document.documentElement.dataset.theme === 'dark';
    $btn($('theme'), dark ? 'Sun' : 'Moon', dark ? 'المظهر الفاتح' : 'المظهر الداكن');
  }
  theme();
  $('theme').onclick = () => {
    setTheme(document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark');
    theme();
  };
  const len = typeof ExperimentFilm !== 'undefined' ? ExperimentFilm.duration : 15;
  let film,
    clip = cases.find((c) => c.id === location.hash.slice(1)) || cases[0],
    position = 0,
    started = 0,
    playing = false,
    frame = 0,
    stamp = 0,
    phase = '',
    selection = [],
    resumeOnCancel = false;
  try {
    film = ExperimentFilm.create(screen);
  } catch {
    film = null;
  }
  const timer = (t) => '0:' + String(Math.floor(t)).padStart(2, '0');
  const native = () => {
    film = null;
    screen.hidden = true;
    video.hidden = false;
    if (video.getAttribute('src') !== src(clip)) video.src = src(clip);
  };
  function controls() {
    const title = playing ? 'إيقاف مؤقّت' : position >= len ? 'إعادة العرض' : 'تشغيل';
    $btn($('play'), playing ? 'Pause' : position >= len ? 'RotateCcw' : 'Play', title);
    $('toggleScreen').setAttribute('aria-label', title);
  }
  function update() {
    $('time').textContent = timer(position);
    seek.value = String(position);
    const newPhase =
      position >= len
        ? 'اكتمل العرض'
        : position < 2.35
          ? 'قبل المزج'
          : position < 8.7
            ? 'أثناء المزج'
            : 'النتيجة';
    if (phase !== newPhase) {
      $('phase').textContent = phase = newPhase;
    }
    seek.setAttribute('aria-valuetext', arabic(Math.floor(position)) + ' من ١٥ ثانية');
  }
  function display() {
    if (film) {
      try {
        film.draw(clip, position);
      } catch {
        native();
        video.currentTime = position;
        if (playing) startNative();
      }
    } else if (video.hidden) native();
    update();
  }
  function pause() {
    playing = false;
    cancelAnimationFrame(frame);
    frame = 0;
    if (!film) video.pause();
    controls();
  }
  function finish() {
    position = len;
    pause();
    update();
    $('explanation').open = true;
  }
  function tick(now) {
    if (!playing || !film) return;
    if (now - stamp >= 1000 / 30 - 1) {
      stamp = now;
      position = Math.min(len, Math.max(0, (now - started) / 1000));
      display();
      if (position >= len) {
        finish();
        return;
      }
    }
    frame = requestAnimationFrame(tick);
  }
  function mediaProblem() {
    pause();
    $('mediaStatus').hidden = false;
    $('mediaStatus').textContent = 'تعذّر تشغيل الفيديو هنا. جرّب زرّ التحميل أو افتح الشرح أدناه.';
  }
  function startNative() {
    const item = clip;
    video.currentTime = position;
    video.play().catch((err) => {
      if (playing && item === clip && err.name !== 'AbortError') mediaProblem();
    });
  }
  function play(from = position) {
    pause();
    position = from >= len ? 0 : from;
    playing = true;
    controls();
    $('mediaStatus').hidden = true;
    display();
    if (!film) {
      startNative();
      return;
    }
    started = performance.now() - position * 1000;
    stamp = started;
    frame = requestAnimationFrame(tick);
  }
  video.addEventListener('timeupdate', () => {
    if (!film) {
      position = Math.min(len, video.currentTime);
      update();
    }
  });
  video.addEventListener('ended', finish);
  video.addEventListener('error', () => {
    if (!film) mediaProblem();
  });
  function toggle() {
    if (playing) pause();
    else play();
  }
  $('play').onclick = $('toggleScreen').onclick = toggle;
  $('replay').onclick = () => play(0);
  seek.oninput = () => {
    position = Number(seek.value);
    if (!film) video.currentTime = position;
    started = performance.now() - position * 1000;
    display();
    if (position >= len) finish();
    else controls();
  };
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) pause();
  });
  window.addEventListener('pagehide', pause);
  function enlarged() {
    return document.fullscreenElement === stage || stage.classList.contains('enlarged');
  }
  function expandIcon() {
    $btn($('expand'), enlarged() ? 'Shrink' : 'Expand', enlarged() ? 'تصغير المشهد' : 'تكبير المشهد');
  }
  document.addEventListener('fullscreenchange', expandIcon);
  $('expand').onclick = async () => {
    if (document.fullscreenElement === stage) {
      await document.exitFullscreen();
      return;
    }
    if (stage.classList.contains('enlarged')) stage.classList.remove('enlarged');
    else
      try {
        await stage.requestFullscreen();
      } catch {
        stage.classList.add('enlarged');
      }
    expandIcon();
  };
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && stage.classList.contains('enlarged')) {
      stage.classList.remove('enlarged');
      expandIcon();
    }
    if (e.code === 'Space' && !picker.open && !$('cinema').hidden && e.target === document.body) {
      e.preventDefault();
      toggle();
    }
  });
  function size() {
    input.style.height = 'auto';
    input.style.height = input.scrollHeight + 2 + 'px';
    $('reset').hidden = !input.value;
  }
  const messages = {
    empty: 'اكتب مادتين أو ثلاثًا، مثل مي وملح.',
    one: 'اختَر مادة أخرى لتكتمل التجربة.',
    repeat: 'المادة مكرّرة. اختَر مادة مختلفة.',
    missing: 'اسم المادة الأخيرة ناقص.',
    long: 'اكتب أسماء المواد فقط.',
    many: 'تدعم التجربة مادتين أو ثلاثًا.',
    unknown: 'ما تعرّفت على كلّ المواد. اختَر الأسماء من القائمة.',
    pair: 'هذا المزيج غير متاح حاليًا. اختَر تجربة من القائمة.',
  };
  function inspect(submitted = false) {
    size();
    const result = parse(input.value);
    // A previous, valid clip must never be presented as the result of a different request.
    if (!result.clip && playing) pause();
    $('cinema').hidden = $('notes').hidden = !result.clip;
    if (result.clip && result.clip !== clip) load(result.clip, false);

    $('hint').replaceChildren();
    $('hint').classList.toggle('invalid', !!result.error && submitted);
    input.setAttribute('aria-invalid', String(!!result.error && submitted));
    if (result.clip) {
      $('hint').textContent =
        input.value === clip.name ? 'جاهز للمزج · يمكنك تغيير المواد' : 'جاهز للمزج · ' + result.clip.name;
    } else {
      const suggestions =
        result.error === 'one' ? matches(result.ids).filter((c) => c.ids.length === 2) : [];
      $('hint').append(messages[result.error]);
      if (suggestions.length) {
        suggestions.slice(0, 3).forEach((c) => {
          const b = document.createElement('button');
          b.type = 'button';
          b.textContent = materials[c.ids.find((k) => !result.ids.includes(k))][0];
          b.onclick = () => setInput(c.name);
          $('hint').append(b);
        });
      }
    }
    return result;
  }
  function setInput(text) {
    input.value = text;
    inspect();
  }
  const dots = (ids) =>
    '<span class="dots" aria-hidden="true">' +
    ids.map((key) => '<i style="--dot:' + materials[key][1] + '"></i>').join('') +
    '</span>';
  function card(c, kind) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = kind;
    b.dataset.clip = c.id;
    b.innerHTML =
      dots(c.ids) + '<span>' + esc(c.name) + '</span>' + (kind === 'example' ? icon('CirclePlay', 20) : '');
    b.onclick = () => {
      if (picker.open) {
        resumeOnCancel = false;
        picker.close();
      }
      input.value = c.name;
      load(c, true);
      inspect();
    };
    return b;
  }
  function load(item, autoplay) {
    pause();
    clip = item;
    position = 0;
    $('mediaStatus').hidden = true;
    $('time').textContent = timer(0);
    $('filmName').textContent = clip.name;
    $('explanation').open = false;
    $('result').textContent = clip.title;
    $('reason').textContent = clip.detail;
    $('source').href = sourceGroups.find(([ids]) => ids.split(' ').includes(clip.id))[1];
    $('download').href = src(clip);
    $('download').download = 'Ibn-Alhaytham-' + clip.id + '.mp4';
    $('download').setAttribute('aria-label', 'تحميل فيديو ' + clip.name + ' بصيغة MP4');
    screen.setAttribute('aria-label', 'محاكاة ' + clip.name + '، ' + clip.observation + '، ' + clip.cause);
    const featured = ['fizz', 'rose', 'layers', 'brine', 'diffusion', 'spectrum'];
    const picks = featured.filter((id) => id !== clip.id).slice(0, 4);
    $('presets').replaceChildren(
      ...picks.map((id) =>
        card(
          cases.find((c) => c.id === id),
          'preset'
        )
      )
    );
    if (!film) native();
    if (autoplay) {
      try {
        history.replaceState(null, '', '#' + item.id);
      } catch {}
      play(0);
      const box = $('cinema').getBoundingClientRect();
      if (box.bottom > innerHeight + 3 || box.top < 0) {
        $('cinema').scrollIntoView({
          block: 'center',
          behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth',
        });
      }
    } else {
      if (film) {
        try {
          film.draw(clip, 4.4);
          phase = $('phase').textContent = 'معاينة · ١٥ ثانية';
        } catch {
          native();
          update();
        }
      } else update();
      seek.value = '0';
      controls();
    }
  }
  input.oninput = () => {
    if (playing) pause();
    inspect();
  };
  input.onkeydown = (e) => {
    if (e.key === 'Enter' && !e.isComposing) {
      e.preventDefault();
      $('mix').requestSubmit();
    }
  };
  $('reset').onclick = () => {
    pause();
    setInput('');
    input.focus();
  };
  $('mix').onsubmit = (e) => {
    e.preventDefault();
    const result = inspect(true);
    if (!result.clip) {
      pause();
      input.focus();
      return;
    }
    input.blur();
    load(result.clip, true);
  };
  function drawChoices() {
    const possible = matches(selection);
    for (const b of $('materials').children) {
      const key = b.dataset.material,
        chosen = selection.includes(key);
      b.setAttribute('aria-pressed', String(chosen));
      b.disabled = !chosen && !possible.some((c) => c.ids.includes(key));
    }
    const item = resolve(selection);
    $('usePick').disabled = !item;
    $('pickHint').textContent = selection.length
      ? selection.map((k) => materials[k][0]).join(' + ') +
        (item ? ' · تجربة متاحة' : ' · اختر مادة إضافية')
      : 'اختَر مادتين أو ثلاثًا. تظهر المواد المتوافقة مع اختيارك.';
  }
  function show(browse) {
    resumeOnCancel = playing;
    pause();
    $('materials').hidden = $('foot').hidden = browse;
    $('examples').hidden = !browse;
    $('pickTitle').textContent = browse ? 'كلّ التجارب' : 'اختر المواد';
    if (!browse) {
      const { ids, error } = parse(input.value);
      selection = error === 'one' ? ids.slice() : [];
      drawChoices();
    } else $('pickHint').textContent = arabic(cases.length) + ' تجربة · اضغط على أيّ مزيج لتشغيل الفيديو.';
    picker.showModal();
    picker.querySelector('.scrollArea').scrollTop = 0;
  }
  for (const [key, [name, col]] of Object.entries(materials)) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'choice';
    b.dataset.material = key;
    b.innerHTML = '<i class="swatch" style="--dot:' + col + '"></i>' + esc(name);
    b.onclick = () => {
      if (selection.includes(key)) selection = selection.filter((i) => i !== key);
      else selection.push(key);
      drawChoices();
    };
    $('materials').append(b);
  }
  window.addEventListener('hashchange', () => {
    const selected = cases.find((c) => c.id === location.hash.slice(1));
    if (selected) {
      input.value = selected.name;
      load(selected, false);
      inspect();
    }
  });
  $('choose').onclick = () => show(false);
  $('browse').onclick = () => show(true);
  $('dismiss').onclick = () => picker.close();
  $('clearPick').onclick = () => {
    selection = [];
    drawChoices();
  };
  $('usePick').onclick = () => {
    const item = resolve(selection);
    if (!item) return;
    resumeOnCancel = false;
    picker.close();
    setInput(item.name);
    $('mix').querySelector('.mixBtn').focus({ preventScroll: true });
  };
  picker.onclose = () => {
    if (resumeOnCancel && !document.hidden) play();
    resumeOnCancel = false;
  };
  $('examples').replaceChildren(...cases.map((c) => card(c, 'example')));
  window.addEventListener('resize', size);
  input.value = clip.name;
  load(clip, false);
  inspect();
  document.fonts?.ready.then(() => {
    size();
    if (!playing && film) {
      try {
        film.draw(clip, phase.startsWith('معاينة') ? 4.4 : position);
      } catch {
        native();
      }
    }
  });
})();
