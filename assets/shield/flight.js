'use strict';
const ShieldFlight = (() => {
  const low = matchMedia('(prefers-reduced-motion: reduce)');
  const world = ShieldWorld;
  let boss = false,
    frozen = false;
  const stage = $('air'),
    canvas = $('effects'),
    ctx = canvas.getContext('2d'),
    gun = $('gun'),
    fleet = $('fleet');
  const clamp = (v, min, max) => Math.max(min, Math.min(max, v));
  const sprite = (n) => (n % 3) * 50 + '% ' + Math.floor(n / 3) * 50 + '%';
  let w = 1,
    h = 1,
    gunWidth = 0,
    aim = 4,
    angle = 4,
    drawn = -1,
    time = 0,
    raid = false,
    actors = [],
    shots = [],
    particles = [],
    pulse = 0;
  let sound = false,
    ac,
    noise;
  let carrierWidth = 0;
  function enable(on) {
    sound = on;
    if (on) {
      try {
        if (!ac) {
          ac = new (window.AudioContext || window.webkitAudioContext)();
          noise = ac.createBuffer(1, ac.sampleRate, ac.sampleRate);
          const samples = noise.getChannelData(0);
          for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;
        }
        ac.resume().catch(() => {});
      } catch {
        sound = false;
      }
    }
    return sound;
  }
  // Small synthesized sound effects. Nothing streams or plays in the background.
  function effect(kind) {
    if (!sound || !ac || ac.state === 'closed') return;
    const now = ac.currentTime;
    const source = kind === 'blast' ? ac.createBufferSource() : ac.createOscillator();
    const gain = ac.createGain();
    if (kind === 'blast') {
      source.buffer = noise;
      const filter = ac.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(1700, now);
      filter.frequency.exponentialRampToValueAtTime(85, now + 0.45);
      source.connect(filter).connect(gain);
    } else {
      source.type = kind === 'shot' ? 'triangle' : 'sine';
      const [a, b] = { shot: [840, 79], lock: [580, 810], damage: [136, 38], ready: [270, 665] }[kind];
      source.frequency.setValueAtTime(a, now);
      source.frequency.exponentialRampToValueAtTime(b, now + 0.15);
      source.connect(gain);
    }
    gain.connect(ac.destination);
    const duration = kind === 'blast' ? 0.62 : kind === 'damage' ? 0.37 : kind === 'lock' ? 0.09 : 0.23;
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(kind === 'blast' ? 0.55 : 0.11, now + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    source.start(now);
    source.stop(now + duration);
  }
  function size() {
    w = stage.clientWidth || 1;
    h = stage.clientHeight || 1;
    gunWidth = gun.clientWidth;
    const dpr = Math.min(devicePixelRatio || 1, 1.5, 1450 / Math.max(w, h));
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (boss) anchors();
  }
  function anchors() {
    carrierWidth = $('raven').offsetWidth;
    const base = stage.getBoundingClientRect();
    for (const a of actors) {
      const box = a.el.querySelector('.label').getBoundingClientRect();
      a.anchor = { x: box.x + box.width / 2 - base.x, y: box.top - base.y };
    }
  }
  function reactors() {
    return (
      world.reactors() ||
      [1, 0, -1].map((s) => ({ x: w / 2 + s * carrierWidth * 0.226, y: h * 0.32 + carrierWidth * 0.046 }))
    );
  }
  function pick(e) {
    const button = e.target.closest('.target');
    if (!boss || !e.detail || e.target.closest('.label')) return button;
    const bounds = stage.getBoundingClientRect();
    const x = e.clientX - bounds.left,
      y = e.clientY - bounds.top;
    const i = reactors().findIndex(
      (p) => Math.hypot(x - p.x, y - p.y) < Math.max(25, carrierWidth * 0.081)
    );
    return i === -1 ? button : actors[i].el;
  }
  if (window.ResizeObserver) new ResizeObserver(size).observe(stage);
  window.addEventListener('resize', size);
  document.fonts?.ready.then(size);
  function aimAt(x) {
    aim = clamp(Math.round(4 + (x / w - 0.5) * 11), 0, 8);
    world.point(x, h * 0.3);
  }
  function center(el) {
    const rect = el.querySelector('.airship').getBoundingClientRect(),
      parent = stage.getBoundingClientRect();
    return { x: rect.left + rect.width / 2 - parent.left, y: rect.top + rect.height / 2 - parent.top };
  }
  function track(el) {
    if (el && !el.disabled) aimAt(center(el).x);
  }
  stage.addEventListener('pointermove', (e) => {
    if (e.pointerType === 'mouse') {
      const bounds = stage.getBoundingClientRect();
      aimAt(e.clientX - bounds.left);
      world.point(e.clientX - bounds.left, e.clientY - bounds.top);
    }
  });
  fleet.addEventListener('focusin', (e) => track(e.target.closest('button')));
  function clear() {
    fleet.replaceChildren();
    actors = [];
    shots = [];
    particles = [];
    time = 0;
    pulse = 0;
    ctx.clearRect(0, 0, w, h);
    $('impact').style.opacity = 0;
    angle = aim = 4;
    gun.style.backgroundPosition = sprite(4);
    drawn = 4;
    gun.style.bottom = '';
    frozen = false;
    world.freeze(false);
  }
  function create(i, label, raidIndex = 0) {
    const el = document.createElement('button');
    el.type = 'button';
    el.className = label ? 'target' : 'target raider';
    el.dataset.index = i;
    const ship = document.createElement('span');
    ship.setAttribute('aria-hidden', 'true');
    ship.className = 'airship';
    el.append(ship);
    if (label) {
      const answer = document.createElement('span');
      answer.className = 'label';
      answer.innerHTML =
        '<kbd aria-hidden="true">' + (i + 1) + '</kbd><bdi dir="auto">' + esc(label) + '</bdi>';
      el.append(answer);
      el.setAttribute('aria-label', i + 1 + '، ' + label);
    } else {
      el.setAttribute('aria-label', 'اعتراض المسيّرة ' + (raidIndex + 1));
      el.dataset.raid = raidIndex;
    }
    fleet.append(el);
    const actor = {
      el,
      ship,
      n: label ? i : raidIndex,
      start: time,
      last: -1,
      age: 0,
      shiftX: 0,
      shiftY: 0,
    };
    actors.push(actor);
    return actor;
  }
  function prepare(options, isBoss = false, damage = 0) {
    clear();
    boss = isBoss;
    $('shell').classList.toggle('boss', boss);
    $('shell').classList.remove('breaking');
    size();
    raid = false;
    options.forEach((choice, i) => create(i, choice));
    if (boss) anchors();
    world.prepare(actors, false, boss, damage);
    advance(0);
  }
  function incoming(index) {
    raid = true;
    for (const a of actors) a.el.remove();
    actors = [];
    const a = create(0, null, index);
    a.el.style.left = '50%';
    a.el.style.top = '38%';
    move(a);
    world.prepare(actors, true, false);
    return a.el;
  }
  function move(a) {
    if (a.el.disabled) return;
    const life = time - a.start,
      t = low.matches ? 0 : life;
    a.age = life;
    const n = a.n,
      phase = t * (raid ? 2.25 : 1.1) + n * 2.03;
    const enter = low.matches ? 1 : 1 - Math.pow(1 - Math.min(1, t / 0.45), 3);
    const bank = low.matches ? 0 : Math.cos(phase) * (raid ? 8 : 4);
    const idx = clamp(Math.round(4 + bank * 0.47), 0, 8);
    if (!world.on() && a.last !== idx) {
      a.ship.style.backgroundPosition = sprite(idx);
      a.last = idx;
    }
    if (raid) {
      const x = Math.sin(phase + 0.73) * w * 0.29,
        y = Math.cos(phase * 1.34 + 1.27) * h * 0.238;
      a.shiftX = x;
      a.shiftY = y;
      a.el.style.transform = 'translate(-50%,-50%) translate(' + x + 'px,' + y + 'px)';
    }
    if (world.on() || boss) {
      a.ship.style.transform = '';
      return;
    }
    const dy = raid || low.matches ? 0 : Math.sin(phase) * Math.min(6, h * 0.015);
    a.ship.style.transform =
      'translateY(' +
      dy +
      'px) rotate(' +
      bank +
      'deg) scale(' +
      (0.66 + 0.34 * enter) * (1 + 0.052 * Math.sin(phase - 0.9)) +
      ')';
  }
  function shoot(el, good) {
    const p = world.target(el, good) || (boss ? reactors()[+el.dataset.index] : center(el));
    aimAt(p.x);
    const startX = w * 0.5 + (aim - 4) * gunWidth * 0.069;
    const startY = h - gunWidth * 0.435;
    shots.push({
      p,
      startX,
      startY,
      age: 0,
      good,
      el,
      hit: false,
      final: boss && good && $('shell').dataset.bossLeft === '0',
    });
    effect('shot');
  }
  function burst(x, y, good) {
    effect(good ? 'blast' : 'damage');
    if (!good) pulse = 1;
    const amount = low.matches ? 5 : 30;
    for (let i = 0; i < amount; i++) {
      const a = Math.random() * Math.PI * 2,
        speed = 60 + Math.random() * 240;
      particles.push({
        x,
        y,
        vx: Math.cos(a) * speed,
        vy: Math.sin(a) * speed - 49,
        age: 0,
        duration: 0.23 + Math.random() * 0.54,
        size: Math.random() * 2.8 + 1,
        smoke: i % 5 === 0,
      });
    }
  }
  function damage() {
    burst(w / 2, h * 0.86, false);
  }
  function line(x, y, x2, y2, color, width) {
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x2, y2);
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.stroke();
  }
  function glow(x, y, r, col) {
    const grad = ctx.createRadialGradient(x, y, 0, x, y, r);
    grad.addColorStop(0, '#ffffec');
    grad.addColorStop(0.1, col);
    grad.addColorStop(1, 'transparent');
    ctx.fillStyle = grad;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }
  function paint(dt) {
    ctx.clearRect(0, 0, w, h);
    if (boss && !$('shell').classList.contains('breaking')) {
      const cores = reactors();
      for (const [i, a] of actors.entries()) {
        if (!a.anchor || !cores[i] || a.el.classList.contains('omit')) continue;
        const { x, y } = cores[i],
          end = a.anchor;
        const bottom = y + carrierWidth * 0.044;
        if (end.y - bottom <= 2) continue;
        line(x, bottom, end.x, end.y, '#0718225c', 3.5);
        line(x, bottom, end.x, end.y, '#ffe2abae', 1.4);
        ctx.fillStyle = '#ffe2ab';
        ctx.beginPath();
        ctx.arc(end.x, end.y, 2.4, 0, 2 * Math.PI);
        ctx.fill();
      }
    }
    let kick = 0;
    for (const s of shots) {
      s.age += dt;
      const { p, startX: x, startY: y, good } = s,
        t = clamp((s.age - 0.056) / 0.17, 0, 1);
      if (t <= 0) continue;
      if (t < 1) {
        kick = Math.max(kick, Math.sin(t * Math.PI) * 0.024 * gunWidth);
        for (const side of [-1, 1]) {
          const tip = world.tips()?.[side === 1 ? 1 : 0];
          const x0 = tip?.x ?? x + side * gunWidth * 0.094;
          const y0 = tip?.y ?? y;
          const u = Math.max(t - 0.4, 0);
          const ex = x0 + (p.x - x0) * t,
            ey = y0 + (p.y - y0) * t;
          line(x0 + (p.x - x0) * u, y0 + (p.y - y0) * u, ex, ey, '#5cfcffa1', 4);
          line(x0 + (p.x - x0) * u, y0 + (p.y - y0) * u, ex, ey, '#f7ffff', 1.8);
          glow(ex, ey, 17, '#85fffe');
          glow(x0, y0, 25 * (1 - t) + 1, '#65fde9');
        }
      } else {
        if (!s.hit) {
          s.hit = true;
          world.impact(good);
          burst(p.x, p.y, good);
          if (s.final) {
            $('shell').classList.add('breaking');
            for (const k of [-1, 1]) burst(w * 0.5 + k * $('raven').offsetWidth * 0.21, h * 0.31, true);
          }
          if (good) s.el.classList.add('destroyed');
        }
        const b = clamp((s.age - 0.226) / 0.36, 0, 1);
        ctx.globalAlpha = (1 - b) ** 1.5;
        const r = Math.min(w, h) * 0.19 * (0.53 + b);
        ctx.lineWidth = 1.6;
        ctx.strokeStyle = good ? '#ffe792' : '#ff7b46';
        ctx.beginPath();
        ctx.arc(p.x, p.y, r * 0.97, 0, Math.PI * 2);
        ctx.stroke();
        glow(p.x, p.y, r * 1.36, good ? '#ffac31' : '#ff3300');
        ctx.globalAlpha = 1;
      }
    }
    if (!low.matches) gun.style.bottom = kick ? -kick - 4 + 'px' : '';
    for (const p of particles) {
      p.age += dt;
      const a = Math.max(0, 1 - p.age / p.duration);
      ctx.globalAlpha = a;
      if (p.smoke) {
        p.x += p.vx * dt * 0.25;
        p.y -= 30 * dt;
        ctx.fillStyle = '#402e23ac';
        ctx.beginPath();
        ctx.arc(p.x, p.y, 5 + p.age * 21, 0, Math.PI * 2);
        ctx.fill();
      } else {
        p.x += p.vx * dt;
        p.vy += 401 * dt;
        p.y += p.vy * dt;
        line(p.x, p.y, p.x - p.vx * 0.049, p.y - p.vy * 0.049, a > 0.6 ? '#fff4a5' : '#ff8332', a * p.size);
      }
    }
    ctx.globalAlpha = 1;
    shots = shots.filter((s) => s.age < 0.61);
    particles = particles.filter((p) => p.age < p.duration);
    pulse = Math.max(0, pulse - dt * 2.2);
    $('impact').style.opacity = low.matches ? 0 : pulse;
    if (!boss && !shots.length && !particles.length && !pulse) ctx.clearRect(0, 0, w, h);
  }
  function advance(dt) {
    if (!frozen) time += dt;
    angle += clamp(aim - angle, -dt * 39, dt * 39);
    const frame = Math.round(angle);
    if (frame !== drawn) {
      gun.style.backgroundPosition = sprite(frame);
      drawn = frame;
    }
    for (const a of actors) move(a);
    world.advance(dt, shots.length > 0);
    if (boss || shots.length || particles.length || pulse) paint(dt);
  }
  function freeze(value) {
    frozen = value;
    world.freeze(value);
    $('shell').classList.toggle('frozen', value);
  }
  function home() {
    clear();
    freeze(false);
    boss = false;
    $('shell').classList.remove('boss', 'breaking');
    world.home();
  }
  return { prepare, clear, incoming, advance, shoot, damage, enable, effect, freeze, home, pick };
})();
