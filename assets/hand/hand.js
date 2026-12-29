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
  const budget = new HandBudget(localGet('handLite') === '1');
  const simple = () => (current ? budget.simple || current.mainStarted : budget.light);
  const visibleLayers = () => layers.bones || layers.muscles || layers.nerves;
  let w = 0,
    h = 0,
    pending = 0,
    modelPoints = null,
    lastSeen = 0,
    motion = null,
    opacity = 1;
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
    ctx.globalAlpha = (Number($('opacity').value) / 100) * opacity;
    HandAnatomy.draw(ctx, p, layers, !current, simple());
    ctx.restore();
  }
  function clearPose() {
    modelPoints = null;
    lastSeen = 0;
    motion = null;
    opacity = 1;
    if (current && viewer.dataset.mode === 'live') mode('looking');
    paint();
  }
  function size() {
    const rect = $('stage').getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const resized = w !== rect.width || h !== rect.height;
    w = rect.width;
    h = rect.height;
    const maxPixels = simple() ? 960 : current ? 1152 : 1500;
    const dpr = Math.min(
      simple() ? 1 : current ? 1.5 : 2,
      devicePixelRatio || 1,
      maxPixels / Math.max(w, h)
    );
    const width = Math.round(w * dpr),
      height = Math.round(h * dpr);
    if (canvas.width !== width) canvas.width = width;
    if (canvas.height !== height) canvas.height = height;
    ctx.setTransform(canvas.width / w, 0, 0, canvas.height / h, 0, 0);
    if (resized && motion) {
      modelPoints = HandAnatomy.project(motion.marks, video.videoWidth, video.videoHeight, w, h, mirrored);
      motion = modelPoints
        ? { marks: motion.marks, target: modelPoints, done: true, duration: 0, start: lastSeen }
        : null;
    }
    paint();
  }
  if (window.ResizeObserver) new ResizeObserver(size).observe($('stage'));
  else window.addEventListener('resize', size);
  video.onresize = clearPose;
  $('lite').setAttribute('aria-pressed', budget.light);
  $('lite').onclick = () => {
    budget.light = !budget.light;
    localSet('handLite', budget.light ? '1' : '0');
    $('lite').setAttribute('aria-pressed', budget.light);
    size();
  };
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
    if (now - startAt > (budget.light ? 46 : 32)) {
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
  function cancelLoop(r) {
    cancelAnimationFrame(r.frameId);
    if (r.videoId != null) video.cancelVideoFrameCallback?.(r.videoId);
    r.videoId = null;
    clearTimeout(r.timeout);
    r.busy = false;
    if (r.input) {
      r.input.width = r.input.height = 1;
      r.input = r.context = null;
    }
  }
  function end(message = '', switching = false) {
    const r = current;
    current = null;
    if (r) {
      cancelLoop(r);
      if (!switching || !r.ready) {
        r.worker?.terminate();
        r.model?.close();
      }
      stopTracks(r.stream);
    }
    video.pause();
    video.srcObject = null;
    video.hidden = true;
    clearPose();
    if (!switching) {
      size();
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
    r.busy = false;
    const wasSimple = simple();
    budget.measure(now - r.at);
    if (wasSimple !== simple()) size();
    if (r.width !== video.videoWidth || r.height !== video.videoHeight) return;
    const points = HandAnatomy.project(landmarks, r.width, r.height, w, h, mirrored);
    if (!points) {
      r.missed = true;
      return;
    }
    const previous = motion?.target;
    const pose = HandAnatomy.motion(previous, points, now - lastSeen);
    motion = { ...pose, marks: landmarks, from: modelPoints, start: now, done: false };
    lastSeen = now;
    r.missed = false;
    mode('live');
  }
  // Keep rendering independent of inference, but leave an unchanged canvas alone.
  function renderPose(r, now) {
    if (!motion) return;
    const gap = now - lastSeen;
    const fade = r.missed ? Math.max(165, Math.min(285, 2.2 * budget.average)) : 1600;
    if (gap > fade + 95) {
      clearPose();
      return;
    }
    const nextAlpha = Math.min(1, 1 - (gap - fade) / 95);
    if (motion.done && opacity === nextAlpha) return;
    const elapsed = Math.max(0, now - motion.start);
    const next = HandAnatomy.tween(motion.from, motion, elapsed);
    motion.done = elapsed >= motion.duration;
    const changed =
      !modelPoints ||
      opacity !== nextAlpha ||
      next.some((v, i) => Math.abs(v.x - modelPoints[i].x) + Math.abs(v.y - modelPoints[i].y) > 0.38);
    if (!changed) return;
    modelPoints = next;
    opacity = nextAlpha;
    if (visibleLayers()) paint();
  }
  function capture(r) {
    // Downsample before transfer. Only this small surface is read by MediaPipe.
    const [width, height] = budget.size(r.width, r.height);
    if (!r.input) {
      r.input = r.worker ? new OffscreenCanvas(width, height) : document.createElement('canvas');
      r.context = r.input.getContext('2d', { alpha: false });
    }
    if (r.input.width !== width) r.input.width = width;
    if (r.input.height !== height) r.input.height = height;
    r.context.drawImage(video, 0, 0, width, height);
    if (!r.worker) {
      result(r, r.model.detectForVideo(r.input, r.at).landmarks[0]);
      return;
    }
    const frame = r.input.transferToImageBitmap();
    try {
      r.worker.postMessage({ kind: 'frame', frame, time: r.at }, [frame]);
    } catch (error) {
      frame.close();
      throw error;
    }
  }
  function watch(r) {
    if (!valid(r)) return;
    clearTimeout(r.timeout);
    r.ready = true;
    r.fresh = true;
    r.started = performance.now();
    mode('looking');
    // Keep a single pending frame flag. Dropping old frames prevents a latency queue.
    function available() {
      if (!valid(r) || !r.ready) return;
      r.lastVideoFrame = performance.now();
      r.fresh = true;
      r.videoId = video.requestVideoFrameCallback(available);
    }
    if (video.requestVideoFrameCallback) available();
    function loop() {
      if (!valid(r)) return;
      r.frameId = requestAnimationFrame(loop);
      const now = performance.now();
      renderPose(r, now);
      if (r.busy) {
        if (r.worker && now - r.at > 6000) fallback(r);
        return;
      }
      if (video.readyState < 2 || !video.videoWidth) return;
      // Some mobile webviews stop sending video callbacks after a layout change.
      const callbacksActive = r.videoId != null && now - r.lastVideoFrame < 300;
      if (callbacksActive ? !r.fresh : video.currentTime === r.last) return;
      const idle = !visibleLayers() || (r.missed && now - (lastSeen || r.started) > 1000);
      if (now - r.at < budget.interval(r.worker, idle)) return;
      r.fresh = false;
      r.at = now;
      r.last = video.currentTime;
      r.width = video.videoWidth;
      r.height = video.videoHeight;
      r.busy = true;
      try {
        capture(r);
      } catch {
        if (r.worker) fallback(r);
        else end(trackerError);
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
    r.ready = false;
    cancelLoop(r);
    r.worker?.terminate();
    r.worker = null;
    clearPose();
    size();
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
    if (r.model) return watch(r);
    timeout(r);
    if (!window.Worker || !window.OffscreenCanvas?.prototype.transferToImageBitmap) return fallback(r);
    try {
      const reuse = !!r.worker;
      const worker = r.worker || new Worker('assets/hand/tracker.js?v=2');
      r.worker = worker;
      worker.onmessage = ({ data }) => {
        if (!valid(r) || r.worker !== worker) return;
        // Ignore results still in transit from the opposite camera.
        if (data.time != null && data.time !== r.at) return;
        if (data.kind === 'ready') watch(r);
        else if (data.kind === 'result') result(r, data.landmarks);
        else fallback(r);
      };
      worker.onerror = worker.onmessageerror = () => fallback(r);
      if (reuse) watch(r);
      else worker.postMessage({ kind: 'start' });
    } catch {
      fallback(r);
    }
  }
  async function openCamera(switching = false) {
    const reuse = switching && current?.ready ? current : null;
    if (current) end('', !!reuse);
    const r = {
      last: -1,
      at: -100,
      busy: false,
      worker: reuse?.worker,
      model: reuse?.model,
      mainStarted: !!reuse?.model,
    };
    current = r;
    cancelAnimationFrame(pending);
    size();
    if (!window.isSecureContext || !navigator.mediaDevices?.getUserMedia) {
      end('افتح رابط المنصّة الآمن في المتصفّح، ثم اسمح باستخدام الكاميرا.');
      return;
    }
    report();
    mode('permission');
    clearPose();
    try {
      let stream;
      const options = {
        facingMode: { ideal: facing },
        width: { ideal: 960 },
        height: { ideal: 720 },
        frameRate: { ideal: 30, max: 30 },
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
    if (current?.ready) {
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
