'use strict';
// A small 3D renderer for a few atoms. Sphere lighting is evaluated once per element,
// then the camera, depths, joints, labels and picking are computed on each redraw.
const moleculeView = (() => {
  if (typeof moleculeData === 'undefined') return null;
  const { elements } = moleculeData;
  const sprites = new Map();
  const tau = Math.PI * 2;
  const clamp = (value, lo, hi) => Math.min(hi, Math.max(lo, value));
  function sphere(symbol) {
    if (sprites.has(symbol)) return sprites.get(symbol);
    const size = 288,
      surface = document.createElement('canvas');
    surface.width = surface.height = size;
    const ctx = surface.getContext('2d');
    const frame = ctx.createImageData(size, size);
    const rgb = elements[symbol].color.match(/[0-9a-f]{2}/gi).map((c) => parseInt(c, 16));
    for (let j = 0; j < size; j++) {
      for (let i = 0; i < size; i++) {
        const x = ((i + 0.5) * 2) / size - 1,
          y = ((j + 0.5) * 2) / size - 1;
        const r2 = x * x + y * y;
        if (r2 >= 1) continue;
        const z = Math.sqrt(1 - r2),
          p = (j * size + i) * 4;
        const key = Math.max(0, -0.46 * x - 0.74 * y + 0.49 * z);
        const edge = Math.pow(1 - z, 2.2);
        const strip = Math.exp(-((x + 0.32) ** 2 * 19 + (y + 0.51 - x * 0.22 - x * x * 0.47) ** 2 * 440));
        const spot = Math.pow(Math.max(0, -0.46 * x - 0.63 * y + 0.626 * z), 82);
        const rim = Math.pow(Math.max(0, x * 0.91 - y * 0.24 + z * 0.335), 18);
        const reflected = Math.pow(Math.max(0, y * 0.886 - x * 0.34 + z * 0.308), 22);
        const base = 0.29 + 0.68 * key + 0.11 * z + 0.13 * y;
        const white = strip * 156 + spot * 170 + edge * 184;
        frame.data[p] = rgb[0] * base + white + rim * 93 + reflected * 65;
        frame.data[p + 1] = rgb[1] * base + white + rim * 186 + reflected * 70 + 5;
        frame.data[p + 2] = rgb[2] * base + white + rim * 210 + reflected * 96 + 12;
        frame.data[p + 3] = Math.min(255, (1 - r2) * size * 64);
      }
    }
    ctx.putImageData(frame, 0, 0);
    sprites.set(symbol, surface);
    return surface;
  }
  function project(model, yaw, pitch, solid) {
    const sy = Math.sin(yaw),
      cy = Math.cos(yaw),
      sx = Math.sin(pitch),
      cx = Math.cos(pitch);
    const atoms = model.atoms.map(([symbol, x, y, z], id) => {
      const depth = -x * sy + z * cy;
      return {
        symbol,
        id,
        x: x * cy + z * sy,
        y: y * cx - depth * sx,
        z: depth * cx + y * sx,
        radius: elements[symbol].radius * (solid ? 1.74 : 1),
      };
    });
    return atoms;
  }
  function bond(ctx, a, b, count, unit) {
    const length = Math.hypot(a.x - b.x, a.y - b.y);
    if (length < 1) return;
    const width = unit * (count === 1 ? 0.147 : count === 2 ? 0.092 : 0.075);
    ctx.save();
    ctx.translate(a.x, a.y);
    ctx.rotate(Math.atan2(b.y - a.y, b.x - a.x));
    for (let i = 0; i < count; i++) {
      const middle = (i - (count - 1) * 0.5) * width * 1.67;
      const tone = ctx.createLinearGradient(0, middle - width * 0.5, 0, middle + width * 0.5);
      ['#3b5973', '#f9ffff', '#c1dbe9', '#5c7e94', '#25394d', '#91bcd4'].forEach((color, index) =>
        tone.addColorStop(index / 5, color)
      );
      ctx.fillStyle = tone;
      ctx.fillRect(0, middle - width * 0.5, length, width);
      const shade = ctx.createLinearGradient(0, 0, length, 0);
      shade.addColorStop(0, '#051728bc');
      shade.addColorStop(0.53, '#d4eaff22');
      shade.addColorStop(1, '#051728bc');
      ctx.fillStyle = shade;
      ctx.fillRect(0, middle - width * 0.5, length, width);
    }
    ctx.restore();
  }
  function paint(ctx, model, w, h, opts) {
    const { yaw, pitch, solid, zoom, selected, labels, measure, mini } = opts;
    const atoms = project(model, yaw, pitch, solid);
    const minX = Math.min(...atoms.map((p) => p.x - p.radius)),
      maxX = Math.max(...atoms.map((p) => p.x + p.radius));
    const minY = Math.min(...atoms.map((p) => p.y - p.radius)),
      maxY = Math.max(...atoms.map((p) => p.y + p.radius));
    const scale = model.atoms.length === 2 ? 2.14 : model.atoms.length > 3 ? 2.7 : 2.53;
    const box = solid ? scale + 0.57 : scale;
    const unit =
      zoom *
      (mini
        ? 0.93 * Math.min(w / (maxX - minX), h / (maxY - minY))
        : Math.min(
            (w * 0.88) / box,
            (h * 0.9) / Math.max(maxY - minY, box * (model.atoms.length > 3 ? 0.91 : 0.73))
          ));
    ctx.clearRect(0, 0, w, h);
    for (const a of atoms) {
      a.x = w * 0.5 + (a.x - (maxX + minX) * 0.5) * unit;
      a.y = h * 0.5 + (a.y - (maxY + minY) * 0.5) * unit;
      a.r = a.radius * unit;
    }
    // Paint connections first so all segments stop at a sphere surface.
    if (!solid) for (const [from, to, count] of model.bonds) bond(ctx, atoms[from], atoms[to], count, unit);
    const ordered = [...atoms].sort((a, b) => a.z - b.z);
    for (const atom of ordered) {
      const { x, y, r, symbol } = atom;
      ctx.save();
      if (!mini) {
        ctx.shadowOffsetY = 3;
        ctx.shadowBlur = 10;
        ctx.shadowColor = '#00111e90';
      }
      ctx.drawImage(sphere(symbol), x - r, y - r, 2 * r, 2 * r);
      ctx.restore();
      if (!mini && selected === atom.id) {
        ctx.beginPath();
        ctx.arc(x, y, r + 5, 0, tau);
        ctx.strokeStyle = '#7dffe0';
        ctx.lineWidth = 2;
        ctx.stroke();
      }
      if (!mini && labels) {
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.font = `600 ${clamp(r * 0.61, 12, 27)}px Alexandria, Arial`;
        ctx.fillStyle = symbol === 'H' ? '#173458' : 'white';
        ctx.fillText(symbol, x, y + 1);
      }
    }
    if (measure && model.angle) {
      const a = atoms[0],
        half = (model.angle * Math.PI) / 360;
      const radius = unit * 0.61;
      ctx.beginPath();
      ctx.arc(a.x, a.y, radius, Math.PI / 2 - half, Math.PI / 2 + half);
      ctx.strokeStyle = '#ffda91';
      ctx.lineWidth = 2;
      ctx.stroke();
      const x = a.x,
        y = Math.min(h - 15, a.y + radius + 18);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.direction = 'ltr';
      ctx.font = '600 13px Alexandria, Arial';
      ctx.fillStyle = '#ffdf9f';
      ctx.fillText(model.angle + '°', x, y);
    }
    return ordered;
  }
  function preview(canvas, model) {
    const ctx = canvas.getContext('2d');
    if (ctx)
      paint(ctx, model, canvas.width, canvas.height, {
        yaw: 0.34,
        pitch: 0.28,
        solid: false,
        zoom: 1,
        mini: true,
      });
  }
  function mount(canvas, model, onChange) {
    const ctx = canvas.getContext('2d');
    let pose,
      rendered = [],
      frame = 0,
      prev = 0,
      phase = 0,
      width = 0,
      height = 0;
    const fingers = new Map();
    const reduced = matchMedia('(prefers-reduced-motion: reduce)');
    const clear = () => {
      cancelAnimationFrame(frame);
      frame = 0;
      prev = 0;
    };
    function draw() {
      if (!ctx || !width || !height) return;
      rendered = paint(ctx, model, width, height, pose);
    }
    function animate(now) {
      if (!pose.spin || document.hidden || !canvas.isConnected) {
        clear();
        return;
      }
      frame = requestAnimationFrame(animate);
      if (now - prev < 32) return;
      const dt = prev ? Math.min(65, now - prev) : 0;
      prev = now;
      phase += dt / 2200;
      pose.yaw = pose.baseYaw + 0.67 * Math.sin(phase);
      pose.pitch = pose.basePitch + 0.21 * Math.sin(phase * 1.35);
      draw();
    }
    function refresh() {
      if (pose.spin && !document.hidden && !frame && ctx) frame = requestAnimationFrame(animate);
      if (!pose.spin || document.hidden) clear();
      draw();
      onChange(pose);
    }
    function reset(next = model) {
      model = next;
      phase = 0;
      const pitch = next.atoms.length === 3 ? 0.04 : 0.32;
      pose = {
        spin: !reduced.matches,
        labels: true,
        solid: false,
        zoom: 1,
        selected: -1,
        measure: false,
        baseYaw: 0.22,
        yaw: 0.22,
        basePitch: pitch,
        pitch,
      };
      refresh();
    }
    function rotate(dx, dy) {
      pose.yaw += dx;
      pose.pitch -= dy;
      pose.spin = false;
      pose.measure = false;
      refresh();
    }
    function zoom(amount) {
      pose.zoom = clamp(pose.zoom * amount, 0.65, 1.58);
      refresh();
    }
    function select(id) {
      pose.selected = id === pose.selected ? -1 : id;
      if (pose.selected >= 0) pose.spin = false;
      refresh();
    }
    function toggle(key) {
      if (key === 'reset') return reset();
      if (key === 'in' || key === 'out') return zoom(key === 'in' ? 1.14 : 1 / 1.14);
      if (key === 'spin') {
        phase = 0;
        pose.baseYaw = pose.yaw;
        pose.basePitch = pose.pitch;
        pose.measure = false;
      }
      if (key === 'measure' && !pose.measure) {
        pose.yaw = 0;
        pose.pitch = 0;
        pose.zoom = 0.95;
        pose.solid = false;
        pose.spin = false;
        pose.selected = -1;
      }
      if (key === 'solid') pose.measure = false;
      pose[key] = !pose[key];
      refresh();
    }
    function resize() {
      width = canvas.clientWidth;
      height = canvas.clientHeight;
      const density = Math.min(2, window.devicePixelRatio || 1);
      canvas.width = Math.round(width * density);
      canvas.height = Math.round(height * density);
      ctx?.setTransform(density, 0, 0, density, 0, 0);
      draw();
    }
    const observer = new ResizeObserver(resize);
    observer.observe(canvas);
    let origin = null,
      moved = false;
    const gap = () => {
      const [a, b] = fingers.values();
      return Math.hypot(a.x - b.x, a.y - b.y);
    };
    canvas.onpointerdown = (e) => {
      if (e.button !== 0 || fingers.size >= 2) return;
      canvas.setPointerCapture(e.pointerId);
      const start = { x: e.clientX, y: e.clientY };
      if (!fingers.size) {
        origin = start;
        moved = false;
      } else moved = true;
      fingers.set(e.pointerId, start);
    };
    canvas.onpointermove = (e) => {
      const old = fingers.get(e.pointerId);
      if (!old) return;
      const before = fingers.size === 2 ? gap() : 0;
      fingers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (before > 0) return zoom(gap() / before);
      moved ||= Math.hypot(e.clientX - origin.x, e.clientY - origin.y) > 4;
      if (moved) rotate((e.clientX - old.x) * 0.013, (e.clientY - old.y) * 0.013);
    };
    canvas.onpointerup = (e) => {
      if (!fingers.delete(e.pointerId) || moved || fingers.size) return;
      const rect = canvas.getBoundingClientRect();
      const item = [...rendered]
        .reverse()
        .find((p) => Math.hypot(p.x - e.clientX + rect.left, p.y - e.clientY + rect.top) < p.r + 5);
      select(item?.id ?? -1);
    };
    canvas.onpointercancel = canvas.onlostpointercapture = (e) => fingers.delete(e.pointerId);
    canvas.onkeydown = (e) => {
      const direction = {
        ArrowLeft: [-0.23, 0],
        ArrowRight: [0.23, 0],
        ArrowUp: [0, -0.23],
        ArrowDown: [0, 0.23],
      }[e.key];
      if (direction) rotate(...direction);
      else if (['+', '=', '-'].includes(e.key)) toggle(e.key === '-' ? 'out' : 'in');
      else if (e.key === ' ') toggle('spin');
      else return;
      e.preventDefault();
    };
    reset();
    resize();
    document.addEventListener('visibilitychange', refresh);
    return {
      reset,
      toggle,
      select,
      destroy() {
        clear();
        observer.disconnect();
        document.removeEventListener('visibilitychange', refresh);
      },
    };
  }
  return { mount, preview, project };
})();
