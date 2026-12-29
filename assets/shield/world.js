'use strict';
// Share a single WebGL context between the hangar and airspace. The HTML controls
// remain usable with the sprite renderer if WebGL, a mesh or a context is missing.
const ShieldWorld = (() => {
  const canvas = $('world'),
    shell = $('shell'),
    air = $('air'),
    display = $('display'),
    quality = $('quality'),
    hangar = $('hangar');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const files = ['scout', 'carrier', 'turret', 'antenna', 'pad'];
  const names = ['مسيّرة الاستطلاع', 'مركبة الزعيم', 'برج الدفاع', 'رادار القاعدة'];
  const colors = [
    [0.95, 0.45, 0.14],
    [0.115, 0.68, 0.82],
    [0.94, 0.14, 0.045],
    [0.37, 0.78, 0.75],
  ];
  const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
  let renderer,
    ready = false,
    lost = false,
    lite = localGet('shield.lite') === '1',
    loading = false;
  let lobby = true,
    t = 0,
    last = 0,
    frame = 0,
    noticeTimer,
    ratio = 1,
    w = 0,
    h = 0,
    detail = 1,
    slow = 0;
  let rotation = 0.41,
    tilt = -0.17,
    hold = null,
    turn = 0,
    item = 0,
    manual = false;
  let noMotion = false,
    hit = 0,
    firing = false,
    fatal = false,
    destroyAt = -1,
    bossDamage = 0;
  let activeBoss = false,
    activeRaid = false,
    aim = 0,
    goal = 0,
    gunLift = 0.22,
    liftGoal = 0.22;
  let actors = [],
    tips = null,
    alignment = [],
    lockedPoint = null,
    carrierSize = 0;
  const on = () => ready && !lite && !lost;
  function status(message) {
    clearTimeout(noticeTimer);
    $('status3d').textContent = message;
    $('status3d').hidden = false;
    noticeTimer = setTimeout(() => ($('status3d').hidden = true), 3000);
  }
  function update() {
    const enabled = on();
    shell.classList.toggle('webgl', enabled);
    shell.dataset.display = enabled ? '3d' : 'lite';
    quality.setAttribute('aria-pressed', String(enabled));
    quality.querySelector('span').textContent = enabled ? '3D' : loading && !lite ? '…' : 'خفيف';
    quality.title = enabled ? 'استخدام العرض الخفيف' : 'تشغيل العرض ثلاثي الأبعاد';
    quality.setAttribute('aria-label', quality.title);
    hangar.hidden = !enabled || !lobby;
    canvas.hidden = !enabled;
    canvas.tabIndex = lobby && enabled ? 0 : -1;
    canvas.setAttribute('aria-hidden', String(!lobby));
    if (!enabled) {
      cancelAnimationFrame(frame);
      frame = 0;
      return;
    }
    try {
      resize();
      if (lobby) startLobby();
      else renderField(0);
    } catch {
      fallback();
    }
  }
  function fallback() {
    ready = false;
    update();
    status('اشتغل العرض الخفيف. اضغط زرّ المجسّمات لإعادة المحاولة.');
  }
  let models;
  async function init() {
    if (lite || lost || loading) {
      update();
      return;
    }
    if (ready) {
      update();
      return;
    }
    loading = true;
    update();
    try {
      if (!renderer) renderer = ShieldRenderer.create(canvas);
      if (!models)
        models = await Promise.all(
          files.map(async (file) => {
            const response = await fetch('assets/shield/' + file + '.bin?v=2');
            if (!response.ok) throw Error(file);
            return response.arrayBuffer();
          })
        );
      if (lost) return;
      models.forEach((bytes, i) => renderer.add(bytes, i));
      ready = true;
    } catch {
      models = null;
      status('العرض الخفيف متاح. تعذّر تحميل المجسّمات على هذا المتصفّح.');
    } finally {
      loading = false;
      update();
    }
  }
  canvas.addEventListener('webglcontextlost', (e) => {
    e.preventDefault();
    lost = true;
    ready = false;
    renderer = null;
    update();
    status('انتقلنا للعرض الخفيف لتستمرّ في اللعب.');
  });
  canvas.addEventListener('webglcontextrestored', () => {
    lost = false;
    init();
  });
  quality.onclick = () => {
    if ((loading && !lite) || on()) {
      lite = true;
      localSet('shield.lite', '1');
      update();
      status('العرض الخفيف مفعّل');
    } else {
      lite = false;
      localSet('shield.lite', '0');
      if (lost) {
        status('العرض الثلاثي غير متاح الآن. تقدر تكمل بالوضع الخفيف.');
        return;
      }
      init();
    }
  };
  function resize() {
    if (!on()) return;
    const nextW = canvas.clientWidth,
      nextH = canvas.clientHeight;
    if (nextW < 2 || nextH < 2) return;
    w = nextW;
    h = nextH;
    ratio = Math.min(1.8, devicePixelRatio || 1, 1250 / Math.max(w, h)) * detail;
    renderer.resize(w, h, ratio, lobby);
    if (lobby) {
      preview(0);
      return;
    }
    const parent = air.getBoundingClientRect();
    for (const a of actors) a.ship.style.transform = '';
    for (const a of actors) {
      const pos = a.ship.getBoundingClientRect();
      a.pose = {
        x: pos.x + pos.width / 2 - parent.x,
        y: pos.y + pos.height / 2 - parent.y,
        span: a.ship.offsetWidth,
      };
    }
    if (activeBoss) carrierSize = $('raven').offsetWidth;
  }
  function refresh() {
    if (!on()) return;
    try {
      resize();
      if (!lobby) renderField(0);
    } catch {
      fallback();
    }
  }
  if (window.ResizeObserver) new ResizeObserver(refresh).observe(canvas);
  else window.addEventListener('resize', refresh);
  document.fonts?.ready.then(refresh);
  function swap(home) {
    if (home === lobby) return;
    lobby = home;
    hold = null;
    turn = 0;
    cancelAnimationFrame(frame);
    frame = 0;
    if (home) display.append(canvas);
    else air.prepend(canvas);
    update();
  }
  function preview(dt) {
    if (!on() || !lobby || !h) return;
    const auto = !reduced.matches && !hold;
    if (auto) t += dt;
    if (auto && !manual) rotation = 0.44 + Math.sin(t * 0.54) * 0.42;
    if (auto && manual) {
      rotation += turn * dt;
      turn *= Math.exp(-dt * 5.2);
    }
    const vertical = Math.abs(Math.sin(tilt));
    const size = Math.min(
      w * [0.77, 0.84, 0.3, 0.64][item],
      (h * [1.43, 1.63, 0.5, 0.68][item]) / (1 + Math.max(0, vertical - (item === 2 ? 0.43 : 0.24)) * 1.64)
    );
    const y =
      h * (item === 2 ? 0.54 : item === 3 ? 0.55 : 0.455) + (auto ? Math.sin(t * 1.28) * h * 0.023 : 0);
    renderer.begin(reduced.matches ? 0 : t);
    renderer.draw(
      item,
      w * 0.5,
      y,
      12,
      size,
      rotation,
      tilt,
      manual ? 0 : 0.074 * Math.cos(t * 0.9),
      colors[item]
    );
  }
  function loop(now) {
    frame = 0;
    if (!lobby || !on() || document.hidden || $('panel').open || reduced.matches) return;
    const elapsed = (now - last) / 1000;
    if (elapsed > 0.029) {
      last = now;
      try {
        preview(Math.min(0.08, elapsed));
      } catch {
        fallback();
        return;
      }
    }
    frame = requestAnimationFrame(loop);
  }
  function startLobby() {
    if (!on() || !lobby) return;
    preview(0);
    if (!frame && !reduced.matches && !document.hidden && !$('panel').open) {
      last = performance.now();
      frame = requestAnimationFrame(loop);
    }
  }
  new MutationObserver(startLobby).observe($('panel'), { attributes: true, attributeFilter: ['open'] });
  reduced.addEventListener?.('change', startLobby);
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) startLobby();
  });
  window.addEventListener('pageshow', startLobby);
  function select(dir) {
    item = (item + dir + 4) % 4;
    turn = 0;
    rotation = 0.38;
    manual = false;
    tilt = [-0.17, 0.17, 0.44, 0.09][item];
    $('modelName').textContent = names[item];
    preview(0);
  }
  $('prevModel').onclick = () => select(-1);
  $('nextModel').onclick = () => select(1);
  canvas.addEventListener('pointerdown', (e) => {
    if (!lobby || !on() || !e.isPrimary) return;
    hold = [e.clientX, e.clientY, e.pointerId];
    turn = 0;
    manual = true;
    canvas.setPointerCapture(e.pointerId);
  });
  canvas.addEventListener('pointermove', (e) => {
    if (!hold || e.pointerId !== hold[2]) return;
    const step = ((e.clientX - hold[0]) * 5) / w;
    rotation += step;
    tilt = clamp(tilt + ((e.clientY - hold[1]) * 3) / h, -1.43, 1.43);
    turn = clamp(step * 18, -2.4, 2.4);
    hold[0] = e.clientX;
    hold[1] = e.clientY;
    if (reduced.matches) preview(0);
  });
  canvas.addEventListener('lostpointercapture', () => {
    hold = null;
  });
  canvas.addEventListener('keydown', (e) => {
    if (!lobby || !e.key.startsWith('Arrow')) return;
    e.preventDefault();
    manual = true;
    if (e.key === 'ArrowRight') rotation += 0.2;
    if (e.key === 'ArrowLeft') rotation -= 0.2;
    if (e.key === 'ArrowDown') tilt += 0.16;
    if (e.key === 'ArrowUp') tilt -= 0.16;
    tilt = clamp(tilt, -1.43, 1.43);
    turn = 0;
    preview(0);
  });
  function prepare(list, raid, boss, damage = 0) {
    actors = list;
    activeRaid = raid;
    activeBoss = boss;
    bossDamage = damage;
    destroyAt = -1;
    hit = 0;
    firing = false;
    fatal = false;
    lockedPoint = null;
    alignment = [];
    tips = null;
    if (lobby) swap(false);
    else refresh();
  }
  function point(x, y) {
    if (!on() || lockedPoint || !w || !h) return;
    goal = clamp((0.5 - x / w) * 1.32, -0.79, 0.79);
    liftGoal = clamp(0.15 + (0.65 - y / h) * 0.39, 0.13, 0.38);
  }
  function target(el, good) {
    if (!on()) return null;
    const i = actors.findIndex((a) => a.el === el);
    const p = alignment[i];
    if (!p) return null;
    point(p.x, p.y);
    lockedPoint = p;
    firing = true;
    fatal = activeBoss && good && bossDamage === 2;
    return p;
  }
  function impact(ok) {
    hit = 0.29;
    firing = false;
    if (activeBoss && ok) {
      bossDamage++;
      if (fatal) destroyAt = t;
    }
  }
  function renderField(dt) {
    if (!on() || lobby || !w || !h) return;
    const wave = Number(shell.dataset.wave) || 0;
    const still = reduced.matches;
    if (!noMotion) t += dt;
    const anim = still ? 0 : t;
    hit = Math.max(0, hit - dt);
    renderer.begin(anim);
    const padWidth = Math.min(w * 0.96, h * 0.7);
    const gunWidth = Math.min(w * 0.405, h * 0.311);
    const gunY = h - gunWidth * 0.175;
    const shake = still ? 0 : hit * 5 * Math.cos(t * 84);
    aim += (goal - aim) * (1 - Math.exp(-dt * (lockedPoint ? 44 : 12)));
    gunLift += (liftGoal - gunLift) * (1 - Math.exp(-dt * 22));
    const pulse = firing ? 0.14 : 0;
    const kick = firing ? 0.77 : 0;
    renderer.draw(4, w / 2 + shake, gunY + gunWidth * 0.068, 10, padWidth, 0, 0.42, 0, colors[3]);
    const antennaWidth = Math.min(w * 0.16, h * 0.107);
    for (const side of [-1, 1]) {
      const x = w * 0.5 + side * Math.min(0.408 * w, 0.47 * h);
      const span = antennaWidth * (side === 1 ? 0.68 : 0.94);
      renderer.draw(3, x + shake, h - span * 0.451, 22, span, 0, 0.11, 0.02 * side, colors[3]);
    }
    const gun = renderer.draw(
      2,
      w / 2 + shake,
      gunY,
      6,
      gunWidth,
      aim,
      gunLift,
      0,
      colors[3],
      pulse,
      0,
      kick
    );
    tips = [-1, 1].map((side) => gun(side * 0.66, 1.09, -4.215 + kick * 0.29));
    if (activeBoss) {
      const pct = destroyAt === -1 ? 0 : clamp((t - destroyAt) * 1.7, 0, 1);
      const sw = still ? 0 : Math.cos(t * 1.43);
      const render = renderer.draw(
        1,
        w * 0.5 + sw * w * 0.012,
        h * 0.32 + sw * h * 0.01 + pct * pct * h * 0.35,
        35,
        carrierSize * (0.87 + sw * 0.015) * (1 - pct * 0.69),
        sw * 0.156,
        0.045 + sw * 0.046,
        sw * 0.041 + pct * 1.67,
        colors[2],
        hit * 3,
        bossDamage * 0.265
      );
      alignment = [render(1.88, 0.024, 1.755), render(0, -0.052, 2.305), render(-1.88, 0.024, 1.755)];
      return;
    }
    for (let i = 0; i < actors.length; i++) {
      const a = actors[i];
      if (!a.pose || a.el.classList.contains('omit') || a.el.classList.contains('destroyed')) continue;
      const p = a.pose;
      const prog = still ? 1 : Math.min(1, a.age / 0.64);
      const entry = (1 - prog) ** 3,
        phase = anim * (activeRaid ? 2.45 : 1.14) + a.n * 1.92;
      let x = activeRaid ? w / 2 + a.shiftX : p.x;
      let y = activeRaid ? h * 0.38 + a.shiftY : p.y;
      const dist = (activeRaid ? 27 : 34 + i * 3) + entry * 18 + Math.sin(phase) * 2.26;
      const flying = !still;
      if (flying && !activeRaid) {
        x += Math.sin(phase) * p.span * 0.038;
        y += Math.cos(phase) * Math.min(6, h * 0.015);
      }
      const span = p.span * (activeRaid ? 0.98 : 0.87) * (1 - entry * 0.52) * (1 + Math.cos(phase) * 0.05);
      const yaw = 0.5 * Math.cos(phase) + (0.5 - x / w) * 0.55;
      const pitch = 0.051 + 0.235 * Math.sin(phase * 0.69);
      const roll = 0.166 * Math.cos(phase * 0.86) + entry * 0.76;
      const transform = renderer.draw(0, x, y, dist, span, yaw, pitch, roll, colors[wave]);
      alignment[i] = transform(0, -0.22, 1.16);
    }
  }
  let debt = 0;
  function advance(dt, force) {
    if (!on()) return;
    try {
      // With stationary targets, the timer can update without redrawing the GPU scene.
      if (
        dt &&
        !force &&
        (noMotion || reduced.matches) &&
        !hit &&
        destroyAt < 0 &&
        Math.abs(aim - goal) < 0.001 &&
        Math.abs(gunLift - liftGoal) < 0.001
      )
        return;
      debt += dt;
      if (!force && dt && debt < 0.015) return;
      if (dt > 0.045) slow++;
      else slow = Math.max(0, slow - 1);
      if (slow >= 12 && detail > 0.6) {
        slow = 0;
        detail *= 0.76;
        resize();
      }
      renderField(debt);
      debt = 0;
    } catch {
      fallback();
    }
  }
  init();
  return {
    on,
    prepare,
    advance,
    refresh,
    point,
    target,
    impact,
    reactors: () => (on() && activeBoss ? alignment : null),
    home: () => swap(true),
    tips: () => (on() ? tips : null),
    freeze: (value) => {
      noMotion = value;
    },
  };
})();
