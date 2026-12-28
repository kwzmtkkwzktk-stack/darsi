'use strict';
// A new tab gets one welcome. Login redirects, reloading, and returning home should never interrupt study.
const departmentFilm = (() => {
  const flag = 'ih.intro.7';
  const assetBase = new URL('.', document.currentScript.src);
  function sources(video) {
    const light =
      navigator.connection?.saveData || matchMedia('(max-width: 820px), (pointer: coarse)').matches;
    const mp4 = 'department-mobile.mp4',
      webm = 'department-lite.webm';
    const h264 = video.canPlayType('video/mp4; codecs="avc1.42E01E"');
    const vp8 = video.canPlayType('video/webm; codecs="vp8"');
    const choices = !h264 && vp8 ? [webm, mp4] : [mp4, webm];
    if (!light && video.canPlayType('video/mp4; codecs="avc1.64001F"')) choices.unshift('department.mp4');
    if (!vp8 && h264) choices.splice(choices.indexOf(webm), 1);
    const urls = choices.map((file) => ({ url: new URL(file, assetBase) }));
    // Some proxies mishandle byte-range requests. Make one complete, small GET as a last resort.
    const host = location.hostname;
    const original = ['dleneiq.sbs', 'www.dleneiq.sbs'].includes(host)
      ? 'https://darsi-ziay.onrender.com/assets/'
      : assetBase;
    urls.push({ url: new URL(!h264 && vp8 ? webm : mp4, original), download: true });
    return urls;
  }
  const runtime = 45;
  const clock = (seconds) =>
    Math.floor(seconds / 60) + ':' + String(Math.floor(seconds % 60)).padStart(2, '0');
  const scenes = [
    [0, 'المقدّمة', 'من عدسةٍ تلتقط الضوء إلى قطرة ماء تخفي عالماً من الجزيئات.', '#60401e'],
    [4.75, 'ابن الهيثم', 'في كتاب المناظر، درس ابن الهيثم كيف يصل الضوء إلى العين.', '#6b4325'],
    [9.25, 'العدسة', 'تغيّر العدسة مسار الضوء لتتشكّل الصورة.', '#28565b'],
    [13.75, 'المختبر', 'في مختبر الكيمياء، تبدأ التجربة بسؤال نختبره بالملاحظة والقياس.', '#134957'],
    [
      18.75,
      'الطيف',
      'يفصل المنشور ألوان الضوء الأبيض. ولكل عنصر طيف مميّز يساعدنا على التعرّف إليه.',
      '#274f76',
    ],
    [23.75, 'قطرة الماء', 'ماذا سنرى لو اقتربنا من قطرة ماء حتى نصل إلى جزيء واحد؟', '#155764'],
    [
      28.25,
      'الجزيئات',
      'ذرّتا هيدروجين وذرّة أكسجين. افتح المختبر ودوّر جزيء الماء لترى الزاوية بين رابطتيه.',
      '#235278',
    ],
    [33.75, 'التدريس', 'من المختبر إلى الصفّ، تساعدنا النماذج على شرح ما لا نراه بالعين.', '#235661'],
    [
      38.75,
      'بغداد',
      'هنا في كلية التربية للعلوم الصرفة ابن الهيثم، ندرس الكيمياء ونتعلّم كيف ندرّسها.',
      '#6b4325',
    ],
  ];
  const compact = matchMedia('(max-width: 760px), (max-height: 560px)');
  function guide() {
    return `<aside id="filmGuide" aria-label="فهرس الفيلم">
      <div class="film-kicker"><span>${icon('GraduationCap', 20)} جامعة بغداد <i></i> قسم الكيمياء</span>
        <button id="filmBack" type="button" aria-label="العودة للفيلم">${icon('X', 19)}</button></div>
      <h2>أثر <em>الضوء</em></h2>
      <p id="filmCaption"></p>
      <div class="film-index-heading"><h3>${icon('Clapperboard', 18)} مشاهد الفيلم</h3><bdi id="filmCount" dir="ltr"></bdi></div>
      <div class="film-tiles">${scenes
        .map(
          (
            [start, name],
            i
          ) => `<button type="button" data-scene="${i}" aria-label="${name}، ${clock(Math.round(start))}">
        <i style="background-position:${(i % 3) * 50}% ${Math.floor(i / 3) * 50}%"></i>
        <bdi dir="ltr">${clock(Math.round(start))}</bdi><span>${name}</span></button>`
        )
        .join('')}</div>
      <button type="button" id="filmExplore">${icon('Atom', 25)}
        <span><strong>مختبر الجزيئات</strong><small>استكشف جزيء الماء بالأبعاد الثلاثة</small></span>
        ${icon('ArrowLeft', 20)}
      </button>
    </aside>`;
  }
  let opened = false;
  function show(automatic = false) {
    if ($('introPlayer') || $('moleculeLab') || !window.HTMLDialogElement?.prototype.showModal) return;
    if (automatic) {
      if (opened || (location.hash && location.hash !== '#home')) return;
      try {
        if (sessionStorage.getItem(flag)) return;
      } catch {}
    }
    const player = document.createElement('dialog');
    player.id = 'introPlayer';
    player.setAttribute('aria-label', 'أثر الضوء، فيلم صامت عن ابن الهيثم وقسم الكيمياء');
    player.innerHTML = `
    <div class="film-layout">
    ${guide()}
    <div class="film-panel">
      <video id="departmentFilm" muted playsinline webkit-playsinline preload="metadata"
        poster="assets/department.webp?v=5" disablepictureinpicture aria-describedby="filmSummary" aria-label="أثر الضوء، فيلم قسم الكيمياء، ٤٥ ثانية"></video>
      <p id="filmSummary" class="film-sr">جامعة بغداد، كلية التربية للعلوم الصرفة ابن الهيثم، قسم الكيمياء. تصوّر فني بالذكاء الاصطناعي للحسن بن الهيثم، رائد البصريات ومؤلف كتاب المناظر، الذي وُلد في البصرة نحو عام ٩٦٥م. ينتقل شعاع من عدسة نحاسية إلى نظارات طالب كيمياء خيالي. تمرّ حزمة ضوء بمنشور زجاجي يفرّقها إلى ألوان الطيف. يساعد تحليل الطيف في التعرّف على العناصر. تسقط قطرة ماء، ونرى نموذجاً ثلاثي الأبعاد لجزيء الماء. يتكوّن جزيء الماء من ذرّتي هيدروجين وذرّة أكسجين. في القسم نتعلّم الكيمياء وفنّ تدريسها.</p>
      <div class="film-head">
        <span class="film-label">${icon('Sparkles', 17)} أثر الضوء</span>
        <button id="skipIntro" type="button" autofocus>${automatic ? 'تخطّي' : 'إغلاق'} ${icon(automatic ? 'SkipForward' : 'X', 17)}</button>
      </div>
      <div id="filmPrompt" hidden>
        <span id="filmMessage" role="status"></span>
        <button id="filmStart" type="button"></button>
        <label id="scenePicker" hidden>انتقل إلى مشهد
        <select id="filmChapter">${scenes.map(([start, name]) => `<option value="${start}">${name} · ${clock(Math.round(start))}</option>`).join('')}</select></label>
      </div>
      <div class="film-bottom">
        <div class="film-extras">
          <button type="button" id="filmIndex" aria-expanded="false" aria-controls="filmGuide">${icon('Clapperboard', 18)} المشاهد ${icon('ChevronUp', 14)}</button>
          <button type="button" id="filmLab">${icon('Atom', 18)} مختبر الجزيئات</button>
        </div>
      <div class="film-controls" dir="ltr">
        <button id="filmToggle" type="button"></button>
        <span id="filmTime">0:00</span>
        <div class="film-track"><input type="range" min="0" max="${runtime}" value="0" step=".1" aria-label="موضع العرض بالثواني" id="filmSeek">
         ${scenes
           .slice(1)
           .map(([sec]) => `<i aria-hidden="true" style="left:${(sec / runtime) * 100}%"></i>`)
           .join('')}</div>
        <span id="filmDuration">${clock(runtime)}</span>
      </div></div>
    </div>
    </div>`;
    const last = document.activeElement;
    document.body.append(player);
    const film = $('departmentFilm'),
      seek = $('filmSeek'),
      toggle = $('filmToggle'),
      chapter = $('filmChapter');
    const choices = sources(film);
    const panel = player.querySelector('.film-panel');
    const tiles = [...player.querySelectorAll('[data-scene]')];
    let sceneIndex = -1,
      resumeFromIndex = false;
    function highlight() {
      const active = scenes.filter(([start]) => start <= position + 0.015).length - 1;
      if (sceneIndex === active) return;
      sceneIndex = active;
      const [, name, caption, tint] = scenes[active];
      player.style.setProperty('--film-light', tint);
      $('filmCaption').textContent = caption;
      $('filmCount').textContent =
        String(active + 1).padStart(2, '0') + ' / ' + String(scenes.length).padStart(2, '0');
      $('filmIndex').setAttribute('aria-label', 'المشاهد، الآن ' + name);
      $('filmLab').innerHTML =
        icon('Atom', 18) + (active === 5 || active === 6 ? 'استكشف الماء' : 'مختبر الجزيئات');
      for (const [i, tile] of tiles.entries())
        tile.setAttribute('aria-current', i === active ? 'true' : 'false');
    }
    function openIndex() {
      resumeFromIndex = playingRequested;
      if (playingRequested) pause();
      player.classList.add('show-guide');
      $('filmIndex').setAttribute('aria-expanded', 'true');
      panel.inert = true;
      $('filmBack').focus({ preventScroll: true });
    }
    function closeIndex(resume) {
      if (!player.classList.contains('show-guide')) return;
      panel.inert = false;
      player.classList.remove('show-guide');
      $('filmIndex').setAttribute('aria-expanded', 'false');
      if (compact.matches) $('filmIndex').focus({ preventScroll: true });
      if (resume && resumeFromIndex && !failed && !document.hidden) play();
    }
    function resizeGuide() {
      if (!compact.matches) closeIndex(true);
    }
    function explore() {
      const resume = player.classList.contains('show-guide') ? resumeFromIndex : playingRequested;
      closeIndex(false);
      if (playingRequested) pause();
      moleculeLab.open('h2o', () => {
        if (player.open && resume && !document.hidden && !failed) play();
      });
    }
    if (window.moleculeLab) $('filmExplore').onclick = $('filmLab').onclick = explore;
    else $('filmExplore').hidden = $('filmLab').hidden = true;
    $('filmIndex').onclick = openIndex;
    $('filmBack').onclick = () => closeIndex(true);
    tiles.forEach(
      (tile, i) =>
        (tile.onclick = () => {
          const at = scenes[i][0];
          if (ready && !failed) jump(at);
          else {
            position = at;
            updateTime();
          }
          if (failed) return;
          closeIndex(false);
          play();
        })
    );
    let duration = runtime,
      position = 0,
      index = 0,
      generation = 0,
      retry = 0;
    let playingRequested = false,
      ready = false,
      failed = false;
    let messageTimer, stallTimer, download, objectURL;
    function remember() {
      try {
        sessionStorage.setItem(flag, '1');
      } catch {}
    }
    function control() {
      toggle.innerHTML = icon(playingRequested ? 'Pause' : 'Play', 18, true);
      toggle.setAttribute('aria-label', playingRequested ? 'إيقاف مؤقت' : 'تشغيل');
    }
    function updateChapter() {
      chapter.value = String(scenes.filter(([start]) => start <= position + 0.025).pop()[0]);
    }
    function updateTime() {
      highlight();
      seek.value = position;
      seek.style.setProperty('--at', (position / duration) * 100 + '%');
      $('filmTime').textContent = clock(position);
      if (!playingRequested && !chapter.matches(':focus')) updateChapter();
    }
    function stopTimers() {
      clearTimeout(messageTimer);
      clearTimeout(stallTimer);
    }
    function prompt(message = '') {
      if (!player.open) return;
      stopTimers();
      playingRequested = false;
      control();
      $('filmMessage').textContent = message;
      $('filmStart').hidden = false;
      $('filmStart').innerHTML =
        icon(failed ? 'RefreshCw' : 'Play', 21, !failed) + (failed ? 'إعادة المحاولة' : 'تشغيل الفيلم');
      $('scenePicker').hidden = failed || !ready;
      if (ready) updateChapter();
      $('filmPrompt').hidden = false;
    }
    function buffering() {
      if (!player.open || !playingRequested) return;
      stopTimers();
      messageTimer = setTimeout(() => {
        if (!player.open || !playingRequested) return;
        $('filmMessage').textContent = index ? 'جارٍ فتح نسخة بديلة…' : 'جارٍ تحميل الفيلم…';
        $('filmStart').hidden = true;
        $('scenePicker').hidden = true;
        $('filmPrompt').hidden = false;
      }, 1800);
      stallTimer = setTimeout(
        () => {
          if (playingRequested) nextSource();
        },
        choices[index]?.download ? 20000 : 10000
      );
    }
    function release() {
      generation++;
      stopTimers();
      ready = false;
      download?.abort();
      download = null;
      film.onloadedmetadata =
        film.onplaying =
        film.onpause =
        film.onwaiting =
        film.onerror =
        film.ontimeupdate =
        film.onended =
          null;
      film.pause();
      film.removeAttribute('src');
      film.load();
      if (objectURL) URL.revokeObjectURL(objectURL);
      objectURL = null;
    }
    function nextSource() {
      if (!player.open || failed) return;
      index++;
      if (index < choices.length && navigator.onLine !== false) {
        return loadSource();
      }
      release();
      failed = true;
      seek.disabled = true;
      prompt(
        navigator.onLine === false
          ? 'انقطع الاتصال بالإنترنت. يمكنك متابعة الدخول.'
          : 'تعذّر تشغيل الفيديو. يمكنك تصفّح المشاهد بالصور أو فتح المختبر.'
      );
    }
    function play() {
      if (!player.open || document.hidden) return;
      playingRequested = true;
      $('filmPrompt').hidden = true;
      control();
      if (failed || (!film.hasAttribute('src') && !download)) {
        if (failed) {
          index = 0;
          retry = Date.now();
          failed = false;
        }
        return loadSource();
      }
      buffering();
      if (download) return;
      const ticket = generation;
      film.play()?.catch((err) => {
        if (ticket !== generation || !player.open || !playingRequested) return;
        // A browser gesture requirement is different from a network or decoder error.
        if (err.name === 'NotAllowedError') prompt();
        else if (err.name !== 'AbortError') nextSource();
      });
    }
    async function loadSource() {
      release();
      const ticket = generation;
      const current = () => ticket === generation && player.open;
      const source = choices[index],
        url = new URL(source.url);
      if (retry) url.searchParams.set('retry', String(retry));
      seek.disabled = true;
      if (playingRequested) buffering();
      else prompt();
      if (source.download) {
        download = new AbortController();
        try {
          const response = await fetch(url, {
            signal: download.signal,
            cache: 'no-store',
            credentials: 'omit',
            referrerPolicy: 'no-referrer',
          });
          if (
            response.status !== 200 ||
            !/^video\/(mp4|webm)\b/i.test(response.headers.get('content-type') || '')
          )
            throw Error('Invalid video');
          const blob = await response.blob();
          if (!current()) return;
          if (!blob.size) throw Error('Empty video');
          objectURL = URL.createObjectURL(blob);
          download = null;
        } catch {
          if (current()) nextSource();
          return;
        }
      }
      film.onloadedmetadata = () => {
        if (!current()) return;
        duration = Number.isFinite(film.duration) && film.duration > 0 ? film.duration : runtime;
        seek.max = duration;
        $('filmDuration').textContent = clock(Math.round(duration));
        if (position > 0) film.currentTime = Math.min(position, duration - 0.05);
        ready = true;
        seek.disabled = false;
        if (!playingRequested) prompt();
      };
      film.onerror = () => {
        if (current() && film.error) nextSource();
      };
      film.onwaiting = buffering;
      film.onplaying = () => {
        if (!current() || film.paused) return;
        if (!playingRequested || document.hidden) {
          film.pause();
          return;
        }
        stopTimers();
        remember();
        $('filmPrompt').hidden = true;
        control();
      };
      film.onpause = () => {
        if (current() && ready && film.paused && !film.ended && !film.error) prompt();
      };
      film.ontimeupdate = () => {
        if (!current() || !ready || !film.readyState || film.seeking || film.error) return;
        if (film.currentTime > position && playingRequested && film.readyState >= 3) {
          stopTimers();
          $('filmPrompt').hidden = true;
        }
        position = film.currentTime;
        updateTime();
      };
      film.onended = dismiss;
      film.src = objectURL || url.href;
      if (playingRequested) play();
    }
    function pause() {
      playingRequested = false;
      film.pause();
      prompt();
    }
    function pauseOrPlay() {
      if (playingRequested) pause();
      else play();
    }
    function dismiss() {
      if (player.open) {
        remember();
        player.close();
      }
    }
    function onVisibility() {
      if (document.hidden && playingRequested) pause();
    }
    player.onclose = () => {
      compact.removeEventListener('change', resizeGuide);
      document.removeEventListener('visibilitychange', onVisibility);
      release();
      player.remove();
      if (last?.isConnected) last.focus({ preventScroll: true });
    };
    player.oncancel = (e) => {
      if (player.classList.contains('show-guide')) {
        e.preventDefault();
        closeIndex(true);
      } else remember();
    };
    $('skipIntro').onclick = dismiss;
    $('filmStart').onclick = play;
    toggle.onclick = film.onclick = pauseOrPlay;
    function jump(value) {
      if (!ready || failed) return;
      position = Number(value);
      film.currentTime = position;
      updateTime();
    }
    chapter.onchange = () => {
      if (ready) {
        jump(chapter.value);
        play();
      }
    };
    seek.oninput = () => jump(seek.value);
    player.onkeydown = (e) => {
      if (e.code === 'Space' && !e.target.closest('button,select,input')) {
        e.preventDefault();
        pauseOrPlay();
      }
    };
    highlight();
    compact.addEventListener('change', resizeGuide);
    player.showModal();
    opened = true;
    document.addEventListener('visibilitychange', onVisibility);
    film.muted = true;
    seek.disabled = true;
    if (automatic && (matchMedia('(prefers-reduced-motion: reduce)').matches || document.hidden)) prompt();
    else play();
  }
  return { welcome: () => show(true), replay: () => show(false) };
})();
