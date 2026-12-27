'use strict';
// A new tab gets one welcome. Login redirects, reloading, and returning home should never interrupt study.
const departmentFilm = (() => {
  const flag = 'ih.intro.4';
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
    player.setAttribute('aria-label', 'فيلم تعريفي صامت عن ابن الهيثم وقسم الكيمياء');
    player.innerHTML = `
    <div class="film-panel">
      <video id="departmentFilm" muted playsinline webkit-playsinline preload="metadata"
        poster="assets/department.webp" disablepictureinpicture aria-describedby="filmSummary" aria-label="فيلم قسم الكيمياء، ٢٤ ثانية"></video>
      <p id="filmSummary" class="film-sr">جامعة بغداد، كلية التربية للعلوم الصرفة ابن الهيثم، قسم الكيمياء. تصوّر فني بالذكاء الاصطناعي للحسن بن الهيثم، رائد البصريات ومؤلف كتاب المناظر، الذي وُلد في البصرة نحو عام ٩٦٥م. يكشف طيف الضوء عن عناصر المادة. يتكوّن جزيء الماء من ذرّتي هيدروجين وذرّة أكسجين. في القسم نتعلّم الكيمياء وفنّ تدريسها.</p>
      <div class="film-head">
        <span>${icon('Clapperboard', 18)} فيلم القسم</span>
        <button id="skipIntro" type="button" autofocus>${automatic ? 'تخطّي' : 'إغلاق'} ${icon(automatic ? 'SkipForward' : 'X', 17)}</button>
      </div>
      <div id="filmPrompt" hidden>
        <span id="filmMessage" role="status"></span>
        <button id="filmStart" type="button"></button>
      </div>
      <div class="film-controls" dir="ltr">
        <button id="filmToggle" type="button"></button>
        <span id="filmTime">0:00</span>
        <input type="range" min="0" max="24" value="0" step=".1" aria-label="موضع العرض بالثواني" id="filmSeek">
        <span>0:24</span>
      </div>
    </div>`;
    const last = document.activeElement;
    document.body.append(player);
    const film = $('departmentFilm'),
      seek = $('filmSeek'),
      toggle = $('filmToggle');
    let failed = false,
      waiting;
    const control = () => {
      toggle.innerHTML = icon(film.paused ? 'Play' : 'Pause', 18, true);
      toggle.setAttribute('aria-label', film.paused ? 'تشغيل' : 'إيقاف مؤقت');
    };
    const prompt = () => {
      if (!player.open || film.ended) return;
      clearTimeout(waiting);
      control();
      $('filmMessage').textContent = failed ? 'تعذّر تحميل الفيلم. يمكنك تخطّيه أو إعادة المحاولة.' : '';
      $('filmStart').innerHTML =
        icon(failed ? 'RefreshCw' : 'Play', 21, !failed) + (failed ? 'إعادة المحاولة' : 'تشغيل الفيلم');
      $('filmPrompt').hidden = false;
    };
    function buffering() {
      clearTimeout(waiting);
      waiting = setTimeout(() => {
        if (player.open && film.readyState < 3) {
          prompt();
          $('filmMessage').textContent = 'جارٍ تحميل الفيلم…';
        }
      }, 3500);
    }
    function play() {
      if (!player.open) return;
      if (failed) {
        failed = false;
        film.load();
      }
      $('filmPrompt').hidden = true;
      buffering();
      film.play()?.catch(prompt);
    }
    function pauseOrPlay() {
      if (film.paused) play();
      else film.pause();
    }
    const dismiss = () => {
      if (player.open) player.close();
    };
    function onVisibility() {
      if (document.hidden && !film.paused) film.pause();
    }
    player.onclose = () => {
      clearTimeout(waiting);
      document.removeEventListener('visibilitychange', onVisibility);
      film.onpause = film.onerror = film.onwaiting = film.onplaying = film.ontimeupdate = film.onended = null;
      film.pause();
      film.removeAttribute('src');
      film.load();
      player.remove();
      if (last?.isConnected) last.focus({ preventScroll: true });
    };
    $('skipIntro').onclick = dismiss;
    $('filmStart').onclick = play;
    toggle.onclick = film.onclick = pauseOrPlay;
    film.onended = dismiss;
    film.onpause = prompt;
    film.onwaiting = buffering;
    film.onerror = () => {
      failed = true;
      prompt();
    };
    film.onplaying = () => {
      clearTimeout(waiting);
      control();
      $('filmPrompt').hidden = true;
    };
    film.ontimeupdate = () => {
      const t = film.currentTime;
      seek.value = t;
      seek.style.setProperty('--at', (t / 24) * 100 + '%');
      $('filmTime').textContent = '0:' + String(Math.floor(t)).padStart(2, '0');
    };
    seek.oninput = () => {
      if (film.readyState) film.currentTime = Number(seek.value);
    };
    player.onkeydown = (e) => {
      if (e.code === 'Space' && e.target.tagName !== 'BUTTON') {
        e.preventDefault();
        pauseOrPlay();
      }
    };
    player.showModal();
    opened = true;
    try {
      sessionStorage.setItem(flag, '1');
    } catch {}
    document.addEventListener('visibilitychange', onVisibility);
    control();
    film.muted = true;
    film.src = 'assets/department.mp4';
    if (automatic && (matchMedia('(prefers-reduced-motion: reduce)').matches || document.hidden)) prompt();
    else play();
  }
  return { welcome: () => show(true), replay: () => show(false) };
})();
