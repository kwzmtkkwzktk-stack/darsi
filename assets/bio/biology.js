'use strict';
(() => {
  initUI();
  document.querySelector('meta[name=theme-color]').content = '#071923';
  const { movies, models, parts, points, chapters } = bioData;
  let canvas = $('cellCanvas');
  const space = $('space'),
    still = $('staticModel'),
    panel = $('cinema');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const has = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
  let id = 'plant',
    lastCell = id,
    view,
    pose,
    frame = 0,
    time = 0,
    visible = true,
    phase = 0;
  function filmTime(seconds) {
    return Math.floor(seconds / 60) + ':' + String(seconds % 60).padStart(2, '0');
  }
  function fill() {
    $('cellList').innerHTML = Object.entries(models)
      .map(
        ([key, [label]]) =>
          `<button type="button" data-cell="${key}"><img alt="" src="assets/bio/${key}.webp"><span>${label}</span></button>`
      )
      .join('');
    $('movies').innerHTML = Object.entries(movies)
      .map(
        ([key, [title, note, duration]]) =>
          `<button type="button" data-movie="${key}"><div><img alt="" src="assets/bio/${key}.webp" loading="lazy"><bdi dir="ltr">${filmTime(duration)}</bdi><i>${icon('Play', 16, true)}</i></div><span>${key === 'microscope' ? '<em>درس جديد</em>' : ''}<strong>${title}</strong><small>${note}</small></span></button>`
      )
      .join('');
  }
  function spin(on) {
    pose.spin = on;
    time = 0;
    $('spin').setAttribute('aria-pressed', on);
    $('spin').innerHTML = icon(on ? 'Pause' : 'Play', 15) + (on ? 'إيقاف' : 'دوران');
    schedule();
  }
  function schedule() {
    const run = pose.spin && view && visible && !panel.open && !document.hidden;
    if (run && !frame) frame = requestAnimationFrame(animate);
    if (!run) {
      cancelAnimationFrame(frame);
      frame = 0;
      time = 0;
    }
  }
  function animate(now) {
    frame = 0;
    if (now - time >= 40) {
      const dt = time ? Math.min(80, now - time) : 0;
      time = now;
      phase += dt * 0.00048;
      pose.y = pose.origin + (view.flat ? phase * 2.4 : 0.45 * Math.sin(phase));
      draw();
    }
    schedule();
  }
  function draw() {
    let location;
    const key = pose.selected;
    if (view && (!view.flat || view.ready)) {
      view.draw(pose);
      if (key) location = view.anchor(key);
    } else {
      still.style.transform = `scale(${pose.zoom / 0.94})`;
      if (key) location = points[id][key].map((n) => 0.5 + ((n - 0.5) * pose.zoom) / 0.94);
    }
    $('locator').hidden = !location;
    if (location) {
      $('locator').style.left = location[0] * 100 + '%';
      $('locator').style.top = location[1] * 100 + '%';
    }
    $('plus').disabled = pose.zoom >= 1.9;
    $('minus').disabled = pose.zoom <= 0.62;
  }
  function size() {
    if (!view) return;
    const { width, height } = space.getBoundingClientRect();
    if (!width || !height) return;
    const density = Math.min(devicePixelRatio || 1, 2, 1200 / width);
    view.resize(Math.round(width * density), Math.round(height * density));
    draw();
  }
  function describe() {
    const selected = pose.selected;
    const [name, body, tone, en] = selected ? parts[selected] : [models[id][1], models[id][2]];
    const detail = selected === 'mito' || selected === 'chloro';
    $('explain').innerHTML =
      `${en ? `<small dir="ltr">${en}</small>` : '<small>استكشف النموذج</small>'}<h3>${name}</h3><p>${body}</p>
 ${detail ? `<button id="inside" data-cell="${selected}">${icon('Search', 15)} كبّر هذه العضيّة</button>` : ''}`;
    for (const b of $('tags').children) b.setAttribute('aria-pressed', b.dataset.part === selected);
    $('up').hidden = !!models[id][3].includes('nucleus');
  }
  function select(key) {
    if (key && !models[id][3].split(' ').includes(key)) return;
    pose.selected = pose.selected === key ? '' : key || '';
    if (pose.selected) spin(false);
    draw();
    describe();
  }
  function choose(key) {
    if (!has(models, key)) return;
    id = key;
    if (!['mito', 'chloro'].includes(key)) lastCell = key;
    phase = 0;
    pose = { x: -0.5, y: -0.37, origin: -0.37, z: -0.13, zoom: 0.94, selected: '' };
    const [, title, , keys] = models[key];
    $('modelTitle').textContent = title;
    still.alt = title;
    canvas.setAttribute('aria-label', title + '، استخدم الأسهم للتدوير');
    still.src = `assets/bio/${key}.webp`;
    for (const el of $('cellList').children) el.setAttribute('aria-pressed', el.dataset.cell === id);
    $('tags').innerHTML = keys
      .split(' ')
      .map(
        (k) =>
          `<button type="button" data-part="${k}"><i style="background:${parts[k][2]}"></i>${parts[k][0]}</button>`
      )
      .join('');
    view?.load(id);
    spin(!reduced.matches && !!view && !view.flat);
    draw();
    describe();
  }
  function zoom(factor) {
    pose.zoom = Math.min(1.9, Math.max(0.62, pose.zoom * factor));
    draw();
  }
  function rotate(x, y) {
    spin(false);
    pose.origin = pose.y += x;
    pose.x += y;
    phase = 0;
    draw();
  }
  $('plus').onclick = () => zoom(1.16);
  $('minus').onclick = () => zoom(1 / 1.16);
  $('spin').onclick = () => {
    phase = 0;
    pose.origin = pose.y;
    spin(!pose.spin);
  };
  $('reset').onclick = () => choose(id);
  $('up').onclick = () => choose(lastCell);
  $('openFilm').onclick = () => play(id);
  function showPreview() {
    spin(false);
    still.hidden = false;
    canvas.hidden = true;
    $('spin').hidden = true;
    $('dimension').textContent = '2D';
    $('moveHelp').textContent = 'اختر جزءًا من القائمة لتحديده على النموذج';
    draw();
  }

  // 36 projections of the same scene, laid out in six rows. Load only the active model.
  function turntable(ctx) {
    let sheet,
      anchors,
      key,
      request = 0,
      index = 0,
      scale = 1,
      locations;
    async function load(model) {
      if (sheet && key === model) return;
      const token = ++request;
      sheet = null;
      showPreview();
      const img = new Image();
      img.src = `assets/bio/turn-${model}.webp`;
      locations ||= fetch('assets/bio/angles.json')
        .then((res) => res.json())
        .catch(() => null);
      try {
        const [, map] = await Promise.all([img.decode(), locations]);
        if (token !== request) return;
        if (!map) locations = null;
        if (map?.[model]?.length !== 36 || img.naturalWidth !== 2304 || img.naturalHeight !== 2016) return;
        sheet = img;
        key = model;
        anchors = map[key];
        canvas.hidden = false;
        still.hidden = true;
        $('spin').hidden = false;
        $('dimension').textContent = '360°';
        $('moveHelp').textContent = 'اسحب أفقيًا للتدوير واستخدم إصبعين للتكبير';
        size();
      } catch {
        // Keep the selectable still image available on slow or interrupted connections.
        if (token === request) {
          sheet = null;
          showPreview();
        }
      }
    }
    function anchor(part) {
      return anchors[index][part]?.map((n) => 0.5 + (n - 0.5) * scale);
    }
    return {
      flat: true,
      get ready() {
        return !!sheet;
      },
      load,
      anchor,
      resize(w, h) {
        canvas.width = w;
        canvas.height = h;
      },
      draw({ zoom, y }) {
        scale = zoom / 0.94;
        index = ((Math.round(((y + 0.37) * 18) / Math.PI) % 36) + 36) % 36;
        const { width: w, height: h } = canvas;
        ctx.clearRect(0, 0, w, h);
        ctx.drawImage(
          sheet,
          (index % 6) * 384,
          Math.floor(index / 6) * 336,
          384,
          336,
          (w * (1 - scale)) / 2,
          (h * (1 - scale)) / 2,
          w * scale,
          h * scale
        );
      },
      pick(x, y) {
        if (!sheet) return;
        let result,
          best = 0.15;
        for (const part in anchors[index]) {
          const [a, b] = anchor(part);
          const dist = Math.hypot(x - a, y - b);
          if (dist < best) {
            best = dist;
            result = part;
          }
        }
        return result;
      },
    };
  }
  function fallback() {
    if (view?.flat) return;
    view = null;
    fingers.clear();
    showPreview();
    // A canvas that previously held a WebGL context can't switch to 2D.
    const replacement = canvas.cloneNode(false);
    canvas.replaceWith(replacement);
    canvas = replacement;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    bindControls();
    view = turntable(ctx);
    view.load(id);
  }
  const fingers = new Map();
  function bindControls() {
    canvas.onkeydown = (e) => {
      const move = { ArrowLeft: [-0.2, 0], ArrowRight: [0.2, 0], ArrowUp: [0, -0.2], ArrowDown: [0, 0.2] }[
        e.key
      ];
      if (move) rotate(...move);
      else if (['-', '+', '='].includes(e.key)) zoom(e.key === '-' ? 1 / 1.16 : 1.16);
      else if (e.key === ' ') $('spin').click();
      else return;
      e.preventDefault();
    };
    let origin,
      moved = false;
    const distance = () => {
      const [a, b] = fingers.values();
      return Math.hypot(a.x - b.x, a.y - b.y);
    };
    canvas.onpointerdown = (e) => {
      if (e.button !== 0 || fingers.size === 2) return;
      canvas.setPointerCapture(e.pointerId);
      const p = { x: e.clientX, y: e.clientY };
      if (!fingers.size) {
        origin = p;
        moved = false;
      } else moved = true;
      fingers.set(e.pointerId, p);
    };
    canvas.onpointermove = (e) => {
      const old = fingers.get(e.pointerId);
      if (!old) return;
      const sep = fingers.size === 2 ? distance() : 0;
      fingers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (sep) return zoom(distance() / sep);
      moved ||= Math.hypot(origin.x - e.clientX, origin.y - e.clientY) > 5;
      if (moved) rotate((e.clientX - old.x) * 0.012, (e.clientY - old.y) * 0.012);
    };
    canvas.onpointerup = (e) => {
      if (!fingers.delete(e.pointerId) || moved || fingers.size || !view) return;
      const r = canvas.getBoundingClientRect();
      select(view.pick((e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height));
    };
    canvas.onpointercancel = canvas.onlostpointercapture = (e) => fingers.delete(e.pointerId);
  }
  bindControls();
  canvas.addEventListener('webglcontextlost', fallback);
  still.onclick = (e) => {
    const r = still.getBoundingClientRect(),
      x = (e.clientX - r.left) / r.width,
      y = (e.clientY - r.top) / r.height;
    let best = 0.16,
      key;
    for (const [k, [a, b]] of Object.entries(points[id])) {
      const distance = Math.hypot(a - x, b - y);
      if (distance < best) {
        key = k;
        best = distance;
      }
    }
    select(key);
  };
  reduced.addEventListener?.('change', () => {
    if (reduced.matches) spin(false);
  });
  new ResizeObserver(size).observe(space);
  new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    schedule();
  }).observe(space);
  document.addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (b?.dataset.cell) choose(b.dataset.cell);
    if (b?.dataset.part) select(b.dataset.part);
    if (b?.dataset.movie) play(b.dataset.movie);
  });
  let video,
    chosen,
    dispose,
    seek = 0;
  function stop() {
    if (!video) return;
    const old = video;
    video = null;
    dispose?.();
    old.pause();
    old.removeAttribute('src');
    old.load();
    old.remove();
  }
  function play(key, start = 0, autoplay = true) {
    if (!has(movies, key)) return;
    stop();
    chosen = key;
    seek = start;
    const horizontal = key === 'scope';
    panel.classList.toggle('wideFilm', horizontal);
    $('title').textContent = movies[key][0];
    $('chapters').innerHTML = horizontal
      ? chapters
          .map(
            (name, i) =>
              `<button data-scene="${i}"><bdi>0:${String(i * 7).padStart(2, '0')}</bdi> ${name}</button>`
          )
          .join('')
      : '';
    $('chapters').hidden = !horizontal;
    $('jump').hidden = !has(models, key);
    $('downloadFilm').hidden = key !== 'microscope';
    $('raw').href = 'assets/bio/' + key + '.mp4';
    if (!panel.open) panel.showModal();
    schedule();
    panel.scrollTop = 0;
    const mp4 = 'assets/bio/' + key + '.mp4',
      webm = 'assets/bio/' + key + '.webm';
    const test = document.createElement('video');
    const light =
      test.canPlayType('video/webm; codecs="vp9,opus"') &&
      (navigator.connection?.saveData || !test.canPlayType('video/mp4; codecs="avc1.4D401F,mp4a.40.2"'));
    const urls = light ? [webm, mp4] : [mp4, webm];
    if (['dleneiq.sbs', 'www.dleneiq.sbs'].includes(location.hostname))
      urls.push('https://darsi-ziay.onrender.com/' + mp4);
    function attempt() {
      stop();
      const url = urls.shift(),
        v = document.createElement('video');
      $('filmIssue').hidden = true;
      video = v;
      v.playsInline = true;
      v.controls = true;
      v.preload = 'metadata';
      v.setAttribute('aria-label', movies[key][0]);
      if (key === 'microscope') {
        v.poster = 'assets/bio/microscope-poster.webp';
        const captions = document.createElement('track');
        captions.kind = 'captions';
        captions.srclang = 'ar';
        captions.label = 'العربية';
        captions.src = 'assets/bio/microscope.vtt';
        v.append(captions);
      }
      $('screen').replaceChildren(v);
      let timer = 0;
      const clear = () => {
        clearTimeout(timer);
      };
      dispose = clear;
      function advance() {
        if (video !== v || !panel.open) return;
        clear();
        if (urls.length) return attempt();
        $('filmIssue').hidden = false;
        $('filmIssue').querySelector('span').textContent = 'تعذّر تشغيل الفيديو على هذا الاتصال.';
      }
      const watch = () => {
        clear();
        if (autoplay) timer = setTimeout(advance, 14000);
      };
      v.onwaiting = watch;
      v.onplaying = clear;
      v.onpause = clear;
      v.onerror = advance;
      v.onloadedmetadata = () => {
        if (video !== v) return;
        if (seek > 0) v.currentTime = Math.min(seek, v.duration - 0.25);
      };
      v.ontimeupdate = () => {
        if (video !== v || v.seeking) return;
        if (v.currentTime > 0) seek = v.currentTime;
        if (horizontal)
          for (const b of $('chapters').children)
            b.setAttribute(
              'aria-pressed',
              Number(b.dataset.scene) === Math.min(6, Math.floor(v.currentTime / 7))
            );
      };
      v.onplay = () => {
        autoplay = true;
      };
      v.src = url;
      if (autoplay) {
        watch();
        v.play().catch((e) => {
          if (e.name === 'NotAllowedError') clear();
        });
      }
    }
    attempt();
  }
  $('chapters').onclick = (e) => {
    const b = e.target.closest('[data-scene]');
    if (!b || !video) return;
    seek = Number(b.dataset.scene) * 7;
    for (const c of $('chapters').children) c.setAttribute('aria-pressed', c === b);
    if (video.readyState) video.currentTime = seek;
    video.play().catch(() => {});
  };
  $('dismiss').onclick = () => panel.close();
  $('retry').onclick = () => play(chosen, seek);
  $('follow').onclick = () => {
    const ids = Object.keys(movies);
    play(ids[(ids.indexOf(chosen) + 1) % ids.length]);
  };
  $('jump').onclick = () => {
    panel.close();
    choose(chosen);
    $('models').scrollIntoView();
  };
  panel.addEventListener('close', () => {
    stop();
    schedule();
    if (location.hash.startsWith('#watch-')) history.replaceState(null, '', '#videos');
  });
  document.addEventListener('visibilitychange', () => {
    schedule();
    if (document.hidden) video?.pause();
  });
  window.addEventListener('pagehide', () => video?.pause());
  fill();
  choose('plant');
  window.addEventListener('DOMContentLoaded', () => {
    try {
      view = createCellModel(canvas);
      canvas.hidden = false;
      still.hidden = true;
      choose(id);
      size();
    } catch {
      fallback();
    }
    const openHash = () => {
      const hash = location.hash.slice(1);
      if (hash.startsWith('watch-')) play(hash.slice(6), 0, false);
      else if (has(models, hash)) choose(hash);
    };
    openHash();
    window.addEventListener('hashchange', openHash);
  });
})();
