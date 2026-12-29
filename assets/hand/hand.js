'use strict';
(() => {
  initUI();
  document.querySelector('meta[name=theme-color]').content = '#071922';
  const canvas = $('drawing'),
    video = $('camera'),
    viewer = $('viewer'),
    ctx = canvas.getContext('2d');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const layers = { bones: true, muscles: true, nerves: true };
  let w = 0,
    h = 0,
    pending = 0,
    modelPoints = null,
    lastSeen = 0,
    lastTick = 0;
  let playing = !reduced.matches,
    progress = 0,
    startAt = performance.now(),
    flex = 0;
  let facing = 'user',
    mirrored = true,
    current = null;
  const valid = (r) => r === current;
  const stopTracks = (s) => s?.getTracks().forEach((track) => track.stop());
  const promptText = {
    demo: ['نموذج تفاعلي', ''],
    permission: ['إذن الكاميرا', 'اسمح باستخدام الكاميرا لبدء التتبّع.'],
    loading: ['تشغيل الكاميرا', 'جارٍ تجهيز التتبّع على جهازك…'],
    looking: ['الكاميرا تعمل', 'افتح كفّك داخل الإطار'],
    live: ['تتبّع مباشر', ''],
  };
  function mode(key) {
    if (viewer.dataset.mode === key && $('begin').dataset.ready) return;
    viewer.dataset.mode = key;
    $('begin').dataset.ready = '1';
    const [name, tip] = promptText[key];
    $('stateText').textContent = name;
    $('tip').textContent = tip;
    $('prompt').hidden = !tip;
    $('example').hidden = key !== 'demo';
    $('flip').hidden = !['looking', 'live'].includes(key);
    for (const el of [$('begin'), $('focusCamera')]) {
      el.classList.toggle('stop', !!current);
      el.innerHTML = current
        ? icon('CameraOff') + (key === 'permission' ? 'إلغاء الطلب' : 'إيقاف الكاميرا')
        : icon('Camera') + 'تشغيل الكاميرا';
    }
    $('instruction').textContent =
      key === 'loading'
        ? 'في أوّل تشغيل تُحمَّل ملفات التتبّع من المنصّة. لا تُرفع الصور.'
        : key === 'live'
          ? 'جرّب فتح أصابعك وثنيها ببطء، وأخفِ أيّ طبقة لمشاهدة الباقي.'
          : 'وجّه باطن يد واحدة نحو الكاميرا وأظهر أطراف الأصابع والمعصم.';
  }
  function paint() {
    ctx.clearRect(0, 0, w, h);
    const p = current ? modelPoints : HandAnatomy.demo(w, h, flex);
    if (!p || !w || !h) return;
    ctx.save();
    if (current && video.videoWidth) {
      const scale = Math.min(w / video.videoWidth, h / video.videoHeight);
      const fw = video.videoWidth * scale,
        fh = video.videoHeight * scale;
      ctx.beginPath();
      ctx.rect((w - fw) * 0.5, (h - fh) * 0.5, fw, fh);
      ctx.clip();
    }
    ctx.globalAlpha = Number($('opacity').value) / 100;
    HandAnatomy.draw(ctx, p, layers, !current);
    ctx.restore();
  }
  function clearPose() {
    modelPoints = null;
    lastSeen = 0;
    lastTick = 0;
    if (current && viewer.dataset.mode === 'live') mode('looking');
    paint();
  }
  function size() {
    const rect = $('stage').getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    w = rect.width;
    h = rect.height;
    const dpr = Math.min(2, devicePixelRatio || 1, 1500 / Math.max(w, h));
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    ctx.setTransform(canvas.width / w, 0, 0, canvas.height / h, 0, 0);
    clearPose();
  }
  if (window.ResizeObserver) new ResizeObserver(size).observe($('stage'));
  else window.addEventListener('resize', size);
  video.onresize = clearPose;
  const layerBtns = document.querySelectorAll('[data-layer]');
  function update() {
    for (const btn of layerBtns) btn.setAttribute('aria-pressed', layers[btn.dataset.layer]);
    $('amount').value = $('opacity').value + '%';
    paint();
  }
  for (const btn of layerBtns)
    btn.onclick = () => {
      const key = btn.dataset.layer;
      layers[key] = !layers[key];
      update();
    };
  $('opacity').oninput = update;
  $('reset').onclick = () => {
    Object.keys(layers).forEach((k) => (layers[k] = true));
    $('opacity').value = 92;
    update();
  };
  function animationState() {
    $('animate').innerHTML = icon(playing ? 'Pause' : 'Play', 16);
    $('animate').setAttribute('aria-label', playing ? 'إيقاف حركة النموذج' : 'تحريك النموذج');
  }
  function demoLoop(now) {
    pending = 0;
    if (current || document.hidden || !playing) return;
    if (now - startAt > 32) {
      progress += Math.min(now - startAt, 100) / 1000;
      flex = (0.5 - 0.5 * Math.cos(progress * 1.08)) ** 2 * 0.68;
      $('flex').value = Math.round(flex * 100);
      paint();
      startAt = now;
    }
    pending = requestAnimationFrame(demoLoop);
  }
  function demo() {
    cancelAnimationFrame(pending);
    animationState();
    paint();
    if (playing && !current) {
      startAt = performance.now();
      pending = requestAnimationFrame(demoLoop);
    }
  }
  $('animate').onclick = () => {
    playing = !playing;
    if (playing) progress = Math.acos(1 - 2 * Math.sqrt(Math.min(1, flex / 0.68))) / 1.08;
    demo();
  };
  $('flex').oninput = (e) => {
    playing = false;
    flex = e.target.value / 100;
    demo();
  };
  reduced.addEventListener?.('change', () => {
    if (reduced.matches) {
      playing = false;
      demo();
    }
  });
  function expand(on) {
    document.body.classList.toggle('immersive', on);
    $('expand').innerHTML = icon(on ? 'Shrink' : 'Expand');
    $('expand').setAttribute('aria-pressed', on);
    $('expand').title = on ? 'تصغير العرض' : 'تكبير العرض';
    $('expand').setAttribute('aria-label', $('expand').title);
    for (const node of document.querySelectorAll('header,.intro,.desk')) node.inert = on;
    if (!on && document.activeElement === $('focusCamera')) $('expand').focus();
    size();
  }
  $('expand').onclick = () => expand(!document.body.classList.contains('immersive'));
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && document.body.classList.contains('immersive')) expand(false);
  });
  function report(message = '') {
    $('error').textContent = message;
    $('error').hidden = !message;
    if (message && document.body.classList.contains('immersive')) expand(false);
  }
  function end(message = '', restart = false) {
    const r = current;
    current = null;
    if (r) {
      cancelAnimationFrame(r.frameId);
      clearTimeout(r.timeout);
      r.worker?.terminate();
      r.model?.close();
      stopTracks(r.stream);
    }
    video.pause();
    video.srcObject = null;
    video.hidden = true;
    clearPose();
    if (!restart) {
      mode('demo');
      report(message);
      demo();
    }
  }
  const trackerError =
    'تعذّر تجهيز التتبّع. تأكّد من الاتصال وافتح الصفحة في متصفّح حديث يدعم WebGL، أو جرّب النموذج التفاعلي.';
  function result(r, landmarks) {
    if (!valid(r)) return;
    const now = performance.now();
    const points = HandAnatomy.project(landmarks, video.videoWidth, video.videoHeight, w, h, mirrored);
    if (points) {
      modelPoints = HandAnatomy.smooth(modelPoints, points, now - lastTick);
      lastTick = lastSeen = now;
      mode('live');
      paint();
    } else if (modelPoints && now - lastSeen > 135) clearPose();
    r.busy = false;
  }
  function watch(r) {
    if (!valid(r)) return;
    clearTimeout(r.timeout);
    mode('looking');
    function loop(now) {
      if (!valid(r)) return;
      r.frameId = requestAnimationFrame(loop);
      if (modelPoints && now - lastSeen > 500) clearPose();
      if (r.busy && r.worker && now - r.at > 8000) {
        fallback(r);
        return;
      }
      if (
        r.busy ||
        video.readyState < 2 ||
        !video.videoWidth ||
        video.currentTime === r.last ||
        now - r.at < (r.worker ? 34 : 55)
      )
        return;
      r.at = now;
      r.last = video.currentTime;
      r.busy = true;
      if (r.worker) {
        const worker = r.worker;
        createImageBitmap(video)
          .then((frame) => {
            if (!valid(r) || r.worker !== worker) {
              frame.close();
              return;
            }
            worker.postMessage({ kind: 'frame', frame, time: now }, [frame]);
          })
          .catch(() => fallback(r));
      } else {
        try {
          result(r, r.model.detectForVideo(video, now).landmarks[0]);
        } catch {
          end(trackerError);
        }
      }
    }
    r.frameId = requestAnimationFrame(loop);
  }
  function timeout(r) {
    clearTimeout(r.timeout);
    r.timeout = setTimeout(() => {
      if (valid(r)) end('استغرق تحميل التتبّع وقتًا طويلًا. تأكّد من الإنترنت وأعد المحاولة.');
    }, 75000);
  }
  async function fallback(r) {
    if (!valid(r) || r.mainStarted) return;
    r.mainStarted = true;
    cancelAnimationFrame(r.frameId);
    r.worker?.terminate();
    r.worker = null;
    r.busy = false;
    clearPose();
    mode('loading');
    timeout(r);
    try {
      const model = await buildTracker();
      if (!valid(r)) {
        model.close();
        return;
      }
      r.model = model;
      watch(r);
    } catch {
      if (valid(r)) end(trackerError);
    }
  }
  function initTracker(r) {
    timeout(r);
    if (!window.Worker || !window.OffscreenCanvas || !window.createImageBitmap) return fallback(r);
    try {
      const worker = new Worker('assets/hand/tracker.js');
      r.worker = worker;
      worker.onmessage = ({ data }) => {
        if (!valid(r) || r.worker !== worker) return;
        if (data.kind === 'ready') watch(r);
        else if (data.kind === 'result') result(r, data.landmarks);
        else fallback(r);
      };
      worker.onerror = () => fallback(r);
      worker.postMessage({ kind: 'start' });
    } catch {
      fallback(r);
    }
  }
  async function openCamera(switching = false) {
    if (current) end('', true);
    if (!window.isSecureContext || !navigator.mediaDevices?.getUserMedia) {
      end('افتح رابط المنصّة الآمن في المتصفّح، ثم اسمح باستخدام الكاميرا.');
      return;
    }
    report();
    const r = { last: -1, at: -100, busy: false };
    current = r;
    mode('permission');
    clearPose();
    try {
      let stream;
      const options = {
        facingMode: { ideal: facing },
        width: { ideal: 960 },
        height: { ideal: 720 },
        frameRate: { ideal: 30 },
      };
      try {
        stream = await navigator.mediaDevices.getUserMedia({ video: options, audio: false });
      } catch (e) {
        if (!valid(r)) return;
        if (e.name !== 'OverconstrainedError') throw e;
        stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: false });
      }
      if (!valid(r) || document.hidden) {
        stopTracks(stream);
        if (valid(r)) end();
        return;
      }
      r.stream = stream;
      const track = stream.getVideoTracks()[0],
        actual = track.getSettings?.().facingMode;
      if (switching && actual && actual !== facing)
        report('لم تتوفّر الكاميرا الأخرى. تستمر المعاينة بالكاميرا المتاحة.');
      if (actual === 'user' || actual === 'environment') facing = actual;
      mirrored = facing === 'user';
      video.classList.toggle('selfie', mirrored);
      track.onended = () => {
        if (valid(r)) end('توقّفت الكاميرا. اضغط تشغيل للمحاولة مجدّدًا.');
      };
      mode('loading');
      video.hidden = false;
      video.muted = true;
      video.srcObject = stream;
      timeout(r);
      await video.play();
      if (!valid(r)) return;
      initTracker(r);
    } catch (e) {
      if (!valid(r)) return;
      const denied =
        'اسمح بالكاميرا من إعدادات الموقع ثم أعد المحاولة. إذا فتحت المنصّة داخل تطبيق، جرّب فتح الرابط في المتصفّح.';
      const errors = {
        NotAllowedError: denied,
        SecurityError: denied,
        NotFoundError: 'لم نعثر على كاميرا. جرّب النموذج التفاعلي أو افتح الصفحة على هاتفك.',
        NotReadableError: 'تعذّر الوصول للكاميرا. أغلِق أي تطبيق آخر يستخدمها ثم أعد المحاولة.',
      };
      end(errors[e.name] || 'تعذّر تشغيل الكاميرا. أعد المحاولة من المتصفّح.');
    }
  }
  $('begin').onclick = $('focusCamera').onclick = () => (current ? end() : openCamera());
  $('flip').onclick = () => {
    if (current) {
      facing = facing === 'user' ? 'environment' : 'user';
      openCamera(true);
    }
  };
  window.addEventListener('pagehide', () => end());
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      if (current) end('أوقفنا الكاميرا عند مغادرة الصفحة. يمكنك تشغيلها مجدّدًا.');
      cancelAnimationFrame(pending);
    } else if (!current) demo();
  });
  mode('demo');
  size();
  demo();
  // Only the explicit camera entry requests access. Returning via history stays in preview.
  const url = new URL(location.href);
  if (url.searchParams.get('camera') === '1' && !document.hidden) {
    url.searchParams.delete('camera');
    history.replaceState(null, '', url);
    openCamera();
  }
})();
