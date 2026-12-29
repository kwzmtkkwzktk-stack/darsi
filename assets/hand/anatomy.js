'use strict';
const HandAnatomy = (() => {
  const mix = (a, b, t) => ({
    x: a.x + (b.x - a.x) * t,
    y: a.y + (b.y - a.y) * t,
    z: a.z + (b.z - a.z) * t,
  });
  const dist = (a, b) => Math.hypot(b.x - a.x, b.y - a.y);
  const mid = (a, b) => mix(a, b, 0.5);
  const normal = (a, b) => {
    const d = dist(a, b) || 1;
    return { x: -(b.y - a.y) / d, y: (b.x - a.x) / d };
  };
  const offset = (a, v, n) => ({ x: a.x + n * v.x, y: a.y + n * v.y, z: a.z });
  const digits = [1, 5, 9, 13, 17];
  const lengths = [
    [51, 40, 35],
    [49, 32, 24],
    [54, 36, 26],
    [50, 35, 24],
    [41, 25, 22],
  ];
  const bases = [
    [-31, -26],
    [-42, -109],
    [-9, -116],
    [23, -108],
    [51, -92],
  ];
  const dir = [-1.27, -0.19, 0, 0.14, 0.36];

  // A joint chain for the camera-free preview. Flexion occurs out of the palm plane.
  function demo(w, h, curl) {
    const points = [{ x: 0, y: 0, z: 0 }];
    for (let d = 0; d < 5; d++) {
      const [x, y] = bases[d];
      let p = { x, y, z: 0 };
      points.push(p);
      const f = curl * (d === 0 ? 0.68 : 0.93 + 0.025 * d);
      let angle = dir[d] * (1 - 0.48 * f);
      for (let i = 0; i < 3; i++) {
        const theta = [0.8, 2.18, 2.79][i] * f;
        const length = lengths[d][i],
          l = length * Math.cos(theta);
        angle += d === 0 ? 0.19 + 0.1 * f : 0;
        p = {
          x: p.x + Math.sin(angle) * l,
          y: p.y - Math.cos(angle) * l,
          z: p.z - length * Math.sin(theta),
        };
        points.push(p);
      }
    }
    const s = Math.max(0.12, Math.min((h - 108) / 263, (w - 34) / 225)),
      tilt = 0.18 * curl;
    return points.map((p) => ({
      x: w * 0.5 + s * (p.x + 20 + p.z * tilt),
      y: h * 0.5 + s * (p.y + 103 - p.z * 0.09),
      z: s * p.z,
    }));
  }
  function project(marks, vw, vh, w, h, mirror) {
    if (!vw || !vh || !w || !h || marks?.length !== 21) return null;
    const scale = Math.min(w / vw, h / vh),
      fw = vw * scale,
      fh = vh * scale;
    return marks.map((m) => ({
      x: (w - fw) * 0.5 + (mirror ? 1 - m.x : m.x) * fw,
      y: (h - fh) * 0.5 + m.y * fh,
      z: m.z * fw,
    }));
  }
  function smooth(old, next, dt) {
    if (!old || !next || dt > 210) return next;
    const size = Math.max(1, dist(next[0], next[9]), dist(next[5], next[17]));
    if (dist(old[0], next[0]) > size * 0.68) return next;
    return next.map((p, i) => {
      const q = old[i],
        speed = Math.min(1, (dist(q, p) / size) * 8);
      return mix(q, p, 1 - Math.exp(-Math.min(150, Math.max(8, dt)) / (52 - 43 * speed)));
    });
  }
  // Between detections, approach the new pose quickly and compensate for a
  // small part of the capture delay. Never extrapolate after a jump or a gap.
  function motion(previous, next, dt) {
    const target = smooth(previous, next, dt);
    if (!target || target === next || dt < 12 || dt > 175) return { target, duration: 0 };
    const size = Math.max(1, dist(target[0], target[9]), dist(target[5], target[17]));
    const duration = Math.min(78, dt * 0.64);
    const lead = Math.min(0.32, 25 / dt);
    const end = target.map((p, i) => {
      const delta = dist(previous[i], p);
      if (delta < size * 0.025 || delta > size * 0.45) return p;
      return mix(previous[i], p, 1 + Math.min(lead, (0.055 * size) / delta));
    });
    return { target, duration, end };
  }
  function tween(from, pose, elapsed) {
    if (!pose.duration || !from || elapsed >= pose.duration) return pose.end || pose.target;
    const t = Math.max(0, elapsed) / pose.duration;
    const amount = 1 - 0.38 * (1 - t) ** 2;
    return pose.target.map((p, i) => mix(mix(from[i], p, amount), pose.end[i], t));
  }
  function draw(c, p, layers, preview = false, lite = false) {
    if (!p || p.length !== 21) return;
    const wrist = p[0],
      width = dist(p[5], p[17]),
      palm = dist(wrist, p[9]);
    const s = (width + palm) / 210;
    if (!Number.isFinite(s) || s < 0.035) return;
    const across = mix(p[5], p[17], 1 / 2);
    const axis = normal(wrist, across);
    const handed = Math.sign((p[17].x - p[5].x) * axis.x + (p[17].y - p[5].y) * axis.y) || 1;
    const lane = (x, t) => offset(mix(wrist, across, t), axis, handed * x * width);
    const lerp = (a, b, t) => mix(a, b, t);
    const base = [p[1], ...digits.slice(1).map((k, i) => lane([-0.235, -0.068, 0.106, 0.256][i], 0.27))];
    const radius = [1.14, 1, 1.04, 0.96, 0.82];
    function curve(points) {
      c.beginPath();
      c.moveTo(points[0].x, points[0].y);
      for (let i = 1; i < points.length - 1; i++) {
        const a = points[i],
          m = mid(a, points[i + 1]);
        c.quadraticCurveTo(a.x, a.y, m.x, m.y);
      }
      const e = points.at(-1);
      c.lineTo(e.x, e.y);
    }
    function stroke(color, w) {
      c.strokeStyle = color;
      c.lineWidth = Math.max(0.32, w * s);
      c.stroke();
    }
    function fill(color) {
      c.fillStyle = color;
      c.fill();
    }
    function gradient(x, y, x1, y1, palette) {
      const g = c.createLinearGradient(x, y, x1, y1);
      palette.forEach((color, i) => g.addColorStop(i / (palette.length - 1), color));
      return g;
    }
    function ell(x, y, rx, ry, color) {
      c.beginPath();
      c.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
      fill(color);
    }
    function limb(a, b, fn) {
      const l = dist(a, b) / s;
      if (l < 0.2) return;
      c.save();
      c.translate(a.x, a.y);
      c.rotate(Math.atan2(b.y - a.y, b.x - a.x));
      c.scale(s, s);
      fn(l);
      c.restore();
    }
    function bone(a, b, r, kind) {
      limb(a, b, (l) => {
        const tip = kind === 'tip',
          met = kind === 'met';
        const w = Math.min(r, Math.max(l * 0.39, r * 0.64)),
          h = tip ? w * 0.72 : w;
        const cap = Math.min(w * 0.63, l * 0.19),
          q = l * 0.48;
        c.beginPath();
        c.moveTo(0.8, 0);
        c.bezierCurveTo(0.8, -w * 0.9, cap, -w * 1.15, 2 * cap, -w * 0.83);
        c.bezierCurveTo(q, -w * 0.48, l - 2 * cap, -h * 0.57, l - 1.45 * cap, -h * 0.78);
        c.bezierCurveTo(l - cap, -h * 1.08, l - 0.7, -h * 0.83, l - 0.7, 0);
        c.bezierCurveTo(l - 0.7, h * 0.86, l - cap, h * 1.1, l - 1.45 * cap, h * 0.81);
        c.bezierCurveTo(l - 2 * cap, h * 0.59, q, w * 0.43, 2 * cap, w * 0.85);
        c.bezierCurveTo(cap, w * 1.14, 0.8, w * 0.92, 0.8, 0);
        c.closePath();
        if (lite) {
          fill('#dbf3f5');
          c.lineWidth = 0.95;
          c.strokeStyle = '#6190a6';
          c.stroke();
          return;
        }
        fill(gradient(0, -w, 0, w, ['#5589a7', '#b9e4ee', '#f8fffc', '#d7e7df', '#8eb6c8', '#527c93']));
        c.lineWidth = 0.92;
        c.strokeStyle = '#beeafa';
        c.stroke();
        c.beginPath();
        c.moveTo(cap * 1.5, -w * 0.43);
        c.quadraticCurveTo(q, -0.13 * w, l - 1.6 * cap, -h * 0.36);
        c.strokeStyle = '#ffffffd9';
        c.lineWidth = 0.85;
        c.stroke();
        ell(1.36 * cap, 0, cap * 0.63, w * 0.66, '#97b2bd42');
        ell(l - 1.35 * cap, 0, cap * 0.71, h * 0.58, '#869da93b');
        if (!met && l > 10) {
          c.beginPath();
          c.moveTo(cap * 1.64, -w * 0.8);
          c.quadraticCurveTo(cap * 2.02, 0, cap * 1.72, w * 0.8);
          c.strokeStyle = '#344f633d';
          c.lineWidth = 0.72;
          c.stroke();
        }
      });
    }
    function carpal(pt, r, skew) {
      c.save();
      c.translate(pt.x, pt.y);
      c.rotate(Math.atan2(across.y - wrist.y, across.x - wrist.x) + skew);
      c.scale(s * r, s * r);
      c.beginPath();
      c.moveTo(-0.97, -0.24);
      c.quadraticCurveTo(-0.75, -1.05, 0.26, -0.94);
      c.quadraticCurveTo(1.07, -0.9, 1, 0.05);
      c.quadraticCurveTo(0.76, 0.93, 0.18, 0.87);
      c.quadraticCurveTo(-1.09, 1.02, -0.97, -0.24);
      fill(lite ? '#b9d9de' : gradient(0, -1, 0, 0.95, ['#91cada', '#effaf6', '#b3ccd3', '#5b8197']));
      c.strokeStyle = '#25485c';
      c.lineWidth = 0.12;
      c.stroke();
      if (!lite) ell(0.08, -0.3, 0.53, 0.27, '#ffffff50');
      c.restore();
    }
    function skeletonPalm() {
      const carpals = [
        [-0.3, 0.205, 8, -0.4],
        [-0.142, 0.209, 7.9, 0],
        [0.03, 0.196, 10, 0.26],
        [0.222, 0.201, 9, -0.22],
        [-0.168, 0.063, 9.4, 0.24],
        [0.014, 0.05, 8.5, 0],
        [0.185, 0.064, 8, -0.2],
        [0.269, 0.103, 5.6, 0.63],
      ];
      for (const [x, t, r, k] of carpals) carpal(lane(x, t), r, k);
      for (let d = 1; d < 5; d++) bone(base[d], p[digits[d]], 7.3 * radius[d], 'met');
    }
    function muscle(a, b, w, curve = 0) {
      limb(a, b, (len) => {
        c.beginPath();
        c.moveTo(0, 0);
        c.bezierCurveTo(0.18 * len, curve - w, 0.6 * len, curve - 1.36 * w, len, 0);
        c.bezierCurveTo(0.64 * len, curve + w * 1.36, 0.19 * len, curve + w, 0, 0);
        const g = lite
          ? '#d85c52'
          : gradient(0, 0.7 * curve - w, 0, 0.7 * curve + w, [
              '#6f2437',
              '#ad3c42',
              '#ef745e',
              '#cd4a43',
              '#6d263b',
            ]);
        fill(g);
        c.lineWidth = 0.75;
        c.strokeStyle = '#ffa688';
        c.stroke();
        const count = lite ? 1 : 4;
        for (let i = -count; i <= count; i++) {
          c.beginPath();
          c.moveTo(len * 0.05, 0);
          const d = i * w * 0.225;
          c.bezierCurveTo(0.32 * len, curve + d, 0.58 * len, curve + d * 1.24, 0.96 * len, 0);
          c.strokeStyle = i % 2 ? '#8e243a96' : '#ffb390a8';
          c.lineWidth = 0.52;
          c.stroke();
        }
      });
    }
    function palmMuscles() {
      for (let i = 1; i < 4; i++) {
        const a = mid(base[i], base[i + 1]);
        const b = lerp(p[digits[i]], p[digits[i + 1]], 0.61);
        muscle(a, b, 6 + i * 0.36, 2 * handed);
      }
      // Muscles of the thumb and little finger and the lumbrical group.
      muscle(lane(-0.02, 0.72), p[2], 11.2, handed * -2);
      muscle(lane(-0.055, 0.07), p[2], 18.6, -handed * 4);
      muscle(lane(-0.2, 0.02), lerp(p[2], p[1], 0.22), 10.5, -handed * 11);
      muscle(lane(0.19, 0.05), p[17], 14.8, handed * 5);
      muscle(lane(0.24, 0.072), lerp(p[17], p[13], 0.28), 9.1, -handed * 4);
      for (let d = 1; d <= 4; d++) {
        const top = offset(p[digits[d]], axis, -handed * s * 6);
        muscle(lerp(lane(0, 0.19), base[d], 0.56), top, 4.7, -handed * 5.2);
      }
    }
    function tendon(points, w) {
      curve(points);
      stroke('#6c2b35d7', w + 1.4);
      stroke('#ffc5ad', w);
      if (!lite) stroke('#fff4d8', w * 0.38);
    }
    function nerve(points, w) {
      curve(points);
      stroke('#452c1ac7', w + 1.55);
      stroke('#ffb32f', w + 0.5);
      if (!lite) stroke('#fff5ad', w * 0.56);
    }
    const paths = [];
    const digital = (k, d, side) => {
      const index = 2 * d + (side > 0 ? 1 : 0);
      if (paths[index]) return paths[index];
      const pts = [];
      for (let i = 0; i < 4; i++) {
        const a = p[Math.max(k, k + i - 1)],
          b = p[Math.min(k + 3, k + i + 1)];
        const shift = handed * side * radius[d] * s * [7.8, 7.3, 6, 3.2][i];
        pts.push(offset(p[k + i], normal(a, b), shift));
      }
      paths[index] = pts;
      return pts;
    };
    function palmNerves() {
      const m = lane(-0.085, 0.51),
        u = lane(0.295, 0.58);
      nerve([lane(-0.075, -0.073), lane(-0.084, 0.14), lane(-0.105, 0.33), m], 3.0);
      nerve([lane(0.202, -0.051), lane(0.247, 0.14), u], 2.58);
      for (let i = 0; i < 5; i++) {
        const root = i === 4 ? u : m;
        const a = i === 0 ? p[2] : p[digits[i]];
        const split = lerp(root, a, 0.73);
        nerve([root, lerp(root, split, 0.48), split], 1.72);
        for (const side of [-1, 1]) {
          const start = digital(digits[i], i, side)[i === 0 ? 1 : 0];
          const from = i === 3 && side === 1 ? u : split;
          nerve([from, mid(from, start), start], 1.28);
        }
      }
    }
    function digit(d) {
      const k = digits[d],
        r = radius[d],
        a = p[k],
        b = p[k + 1],
        e = p[k + 2],
        tip = p[k + 3];
      if (layers.bones) {
        bone(a, b, (d ? 6.6 : 7.3) * r, d ? 'prox' : 'met');
        bone(b, e, 5.65 * r, 'middle');
        bone(e, lerp(e, tip, 0.94), 4.65 * r, 'tip');
      }
      if (layers.muscles) {
        const points = [a, b, e, lerp(e, tip, 0.48)];
        tendon(points, 1.95 * r);
      }
      if (layers.nerves) {
        for (const side of [-1, 1]) nerve(digital(k, d, side).slice(d ? 0 : 1), 1.18 * r);
      }
    }
    function outline() {
      c.save();
      c.fillStyle = '#2a76953d';
      c.strokeStyle = '#4abcce4d';
      c.beginPath();
      const a = lane(-0.28, -0.06),
        b = lane(0.29, -0.06);
      c.moveTo(a.x, a.y);
      const edge = [p[1], p[2], lerp(p[5], p[1], 0.44), p[5], p[9], p[13], p[17], lane(0.48, 0.42), b];
      for (const pt of edge) c.lineTo(pt.x, pt.y);
      c.closePath();
      c.fill();
      stroke('#57c7df34', 17);
      for (let i = 0; i < 5; i++) {
        const k = digits[i];
        curve(p.slice(k, k + 4));
        stroke('#4caecc35', 21 * radius[i]);
      }
      c.restore();
    }
    c.save();
    c.lineCap = c.lineJoin = 'round';
    if (preview) outline();
    const order = [0, 1, 2, 3, 4].sort((a, b) => p[digits[b] + 3].z - p[digits[a] + 3].z);
    const behind = (d) => p[digits[d] + 3].z > p[digits[d]].z + s * 14;
    for (const d of order) if (behind(d)) digit(d);
    if (layers.bones) skeletonPalm();
    if (layers.muscles) {
      c.save();
      if (layers.bones) c.globalAlpha *= 0.86;
      palmMuscles();
      c.restore();
      for (let d = 0; d < 5; d++) {
        const a = lane((d - 2) * 0.052, -0.065),
          b = lane((d - 2) * 0.056, 0.21);
        tendon([a, b, lerp(b, p[digits[d]], 0.66), p[digits[d]]], 2.6 * radius[d]);
      }
    }
    if (layers.nerves) palmNerves();
    for (const d of order) if (!behind(d)) digit(d);
    c.restore();
  }
  return { demo, project, smooth, motion, tween, draw };
})();
if (typeof module !== 'undefined') module.exports = HandAnatomy;
