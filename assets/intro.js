'use strict';
// A new tab gets one welcome. Login redirects, reloading, and returning home should never interrupt study.
const departmentFilm = (() => {
  const flag = 'ih.intro.6';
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
    [0, 'المقدّمة'],
    [4.75, 'ابن الهيثم'],
    [9.25, 'العدسة'],
    [13.75, 'المختبر'],
    [18.75, 'الطيف'],
    [23.75, 'قطرة الماء'],
    [28.25, 'الجزيئات'],
    [33.75, 'التدريس'],
    [38.75, 'بغداد'],
  ];
  let opened = false;
  function show(automatic = false) {
    if ($('introPlayer') || !window.HTMLDialogElement?.prototype.showModal) return;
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
        <select id="filmChapter">${scenes.map(([start, name]) => `<option value="${start}">${name} · ${clock(start)}</option>`).join('')}</select></label>
      </div>
      <div class="film-controls" dir="ltr">
        <button id="filmToggle" type="button"></button>
        <span id="filmTime">0:00</span>
        <input type="range" min="0" max="${runtime}" value="0" step=".1" aria-label="موضع العرض بالثواني" id="filmSeek">
        <span id="filmDuration">${clock(runtime)}</span>
      </div>
    </div>`;
    const last = document.activeElement;
    document.body.append(player);
    const film = $('departmentFilm'),
      seek = $('filmSeek'),
      toggle = $('filmToggle'),
      chapter = $('filmChapter');
    const choices = sources(film);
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
          : 'تعذّر تشغيل الفيلم. يمكنك تخطّيه ومشاهدته لاحقاً من الرئيسية.'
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
      document.removeEventListener('visibilitychange', onVisibility);
      release();
      player.remove();
      if (last?.isConnected) last.focus({ preventScroll: true });
    };
    player.oncancel = remember;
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
