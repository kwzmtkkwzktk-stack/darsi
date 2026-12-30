'use strict';
// One deterministic 15 s timeline for instant playback, seeking and the matching MP4 exports.
const ExperimentFilm = (() => {
  const { materials } = typeof module === 'undefined' ? LabCatalog : require('./catalog.js');
  const side = 960,
    duration = 15,
    pi = Math.PI,
    full = 2 * pi;
  const clamp = (x) => Math.max(0, Math.min(x, 1)),
    smooth = (t, a, b) => {
      const u = clamp((t - a) / (b - a));
      return u * u * (3 - 2 * u);
    };
  const rand = (i) => {
    const v = Math.sin(i * 68.183 + 345.75) * 49872.51;
    return v - Math.floor(v);
  };
  const rgba = (c, a) => 'rgba(' + c + ',' + clamp(a) + ')';
  const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
  const color = (a, b, t) => {
    const from = rgb(a),
      to = rgb(b);
    return (
      '#' +
      from
        .map((v, i) =>
          Math.round(v + (to[i] - v) * clamp(t))
            .toString(16)
            .padStart(2, '0')
        )
        .join('')
    );
  };
  const ink = '#f4f8ff',
    ice = '#92e5fb',
    mint = '#6ae3ca',
    gold = '#ffd288';
  const fluids = {
    water: '#1381af',
    oil: '#e48a0e',
    milk: '#dae3eb',
    vinegar: '#95b9b5',
    lemon: '#e0bc25',
    cabbage: '#8224bc',
    dye: '#054ae1',
  };
  function create(canvas, makeCanvas) {
    const w = canvas.width,
      scale = w / side;
    let g = canvas.getContext('2d', { alpha: false });
    const plate = makeCanvas ? makeCanvas(w, w) : document.createElement('canvas');
    plate.width = w;
    plate.height = w;
    const grad = (a, stops) => {
      stops.forEach((o, i) =>
        Array.isArray(o) ? a.addColorStop(o[0], o[1]) : a.addColorStop(i / (stops.length - 1), o)
      );
      return a;
    };
    const linear = (x, y, X, Y, ...colors) => grad(g.createLinearGradient(x, y, X, Y), colors);
    const radial = (x, y, r, ...colors) => grad(g.createRadialGradient(x, y, 0, x, y, r), colors);
    const fill = (c) => {
      g.fillStyle = c;
      g.fill();
    };
    const stroke = (c, l = 1) => {
      g.strokeStyle = c;
      g.lineWidth = l;
      g.stroke();
    };
    function oval(x, y, rx, ry, c, edge, l) {
      if (rx < 0.01 || ry < 0.01) return;
      g.beginPath();
      g.ellipse(x, y, rx, ry, 0, 0, full);
      if (c) fill(c);
      if (edge) stroke(edge, l);
    }
    function rect(x, y, W, H, c, r = 0, border, l = 1) {
      g.beginPath();
      if (r) g.roundRect(x, y, W, H, r);
      else g.rect(x, y, W, H);
      if (c) fill(c);
      if (border) stroke(border, l);
    }
    function line(x, y, X, Y, c, l = 1) {
      g.beginPath();
      g.moveTo(x, y);
      g.lineTo(X, Y);
      stroke(c, l);
    }
    function label(s, x, y, size, c = ink, max = 900, weight = 600, lang = 'rtl', align = 'center') {
      const face =
        lang === 'ltr'
          ? ' "DejaVu Sans", Arial, sans-serif'
          : ' Alexandria, "DejaVu Sans", "Noto Sans Arabic", sans-serif';
      g.font = weight + ' ' + size + 'px' + face;
      g.direction = lang;
      g.textAlign = align;
      g.textBaseline = 'middle';
      const width = g.measureText(s).width;
      if (width > max) g.font = weight + ' ' + (size * max) / width + 'px' + face;
      g.fillStyle = c;
      g.fillText(s, x, y);
    }
    function glow(x, y, rx, ry, c) {
      g.save();
      g.translate(x, y);
      g.scale(rx, ry);
      oval(0, 0, 1, 1, radial(0, 0, 1, c, '#00000000'));
      g.restore();
    }
    function flask(x, y, k, c) {
      g.save();
      g.translate(x, y);
      g.scale(k, k);
      g.beginPath();
      g.moveTo(-32, -300);
      g.lineTo(-32, -175);
      g.lineTo(-105, -32);
      g.quadraticCurveTo(-119, 7, -83, 7);
      g.lineTo(84, 7);
      g.quadraticCurveTo(119, 7, 105, -32);
      g.lineTo(32, -175);
      g.lineTo(32, -300);
      g.closePath();
      fill(linear(-106, 0, 107, 0, '#97cfee26', '#759ac90a', '#597fc51a', '#c5f9fe22'));
      stroke('#b6d7e454', 4);
      g.clip();
      rect(-120, -94, 240, 126, linear(0, -96, 0, 8, c + 'df', c + '40'));
      oval(0, -94, 64, 6, c + 'ef');
      line(-20, -295, -20, -168, '#e2feff5b', 8);
      line(-20, -168, -88, -24, '#e2feff56', 7);
      g.restore();
      oval(x, y - 300 * k, 40 * k, 5 * k, c + '2a', '#e6f9ff91', 4 * k);
    }
    function drawPlate() {
      g.save();
      g.scale(scale, scale);
      rect(0, 0, side, side, linear(0, 0, 0, side, '#081528', '#122846', '#203968', '#0c1832', '#071329'));
      glow(368, 421, 660, 546, '#137d9bb0');
      glow(885, 477, 510, 512, '#8552f2a0');
      for (let i = 0; i < 21; i++) {
        const x = rand(i) * side,
          y = 170 + rand(i + 27) * 380;
        glow(x, y, 24, 24, i % 2 ? '#76fff337' : '#85afff38');
      }
      g.save();
      g.globalAlpha = 0.46;
      g.filter = 'blur(' + Math.floor(9 * scale) + 'px)';
      for (let i = 0; i < 6; i++)
        rect(i * 181 - 4, 160, 11, 370, linear(0, 160, 0, 470, '#17243a00', '#93dcff38', '#dff5ff16'), 4);
      line(-30, 509, 1000, 509, '#8cb3ff94', 8);
      line(-10, 533, 988, 533, '#050f33c9', 32);
      flask(45, 504, 1.21, '#2ce7d0');
      flask(189, 505, 0.69, '#b3d2e8');
      flask(928, 504, 0.99, '#cf70f3');
      flask(796, 510, 0.58, '#64baff');
      g.restore();
      rect(-4, 562, 970, 292, linear(0, 562, 0, 803, '#0b19394d', '#1e3966', '#0b1831'));
      line(0, 562, 960, 562, '#ccedff18', 2);
      glow(490, 693, 580, 140, '#648ddfa1');
      for (let i = 0; i < 21; i++) {
        const x = rand(i + 22) * 960,
          y = 603 + rand(i + 71) * 120;
        line(x, y, x + 60 + rand(i) * 190, y, '#b1d2ff0b', 1);
      }
      oval(480, 710, 338, 52, '#030d2c71');
      const edge = linear(170, 0, 788, 0, '#6385a5', '#243952', '#142035', '#152237', '#213355', '#486589');
      rect(162, 678, 636, 28, edge);
      oval(480, 706, 318, 47, edge);
      oval(480, 695, 318, 47, null, '#56f6ff9f', 4);
      oval(480, 683, 318, 47, linear(0, 634, 0, 730, '#6484a6', '#152944', '#3a5879'), '#b9f3ffac', 2);
      oval(480, 683, 296, 42, '#0a1a34', '#0c1423', 4);
      oval(480, 683, 285, 38, '#163c56', '#50e1de9f', 2.5);
      glow(480, 689, 335, 42, '#96ffffcf');
      rect(0, 724, 960, 240, linear(0, 724, 0, 827, '#06132a00', '#071529'));
      rect(0, 0, 960, 151, linear(0, 0, 0, 145, '#041023b9', '#06162a00'));
      g.restore();
    }
    const main = g;
    g = plate.getContext('2d');
    drawPlate();
    g = main;
    function body() {
      g.beginPath();
      g.moveTo(271, 280);
      g.lineTo(280, 646);
      g.bezierCurveTo(281, 691, 315, 699, 480, 699);
      g.bezierCurveTo(646, 699, 679, 691, 680, 646);
      g.lineTo(689, 280);
      g.closePath();
    }
    function glassBack() {
      body();
      fill(linear(271, 0, 690, 0, '#d6f5ff4f', '#67abdb16', '#223d6611', '#ffffff0e', '#9ebcfa46'));
      oval(480, 279, 211, 29, '#16355240', '#d4faff8f', 3.5);
      oval(480, 674, 192, 21, '#8af4ffd1', '#c2eeffbd', 4);
    }
    function glassFront() {
      g.save();
      body();
      g.clip();
      rect(
        267,
        270,
        425,
        444,
        linear(
          268,
          0,
          691,
          0,
          '#b8d8f698',
          [0.02, '#eaf6ffcf'],
          [0.035, '#12344b45'],
          [0.065, '#ffffff50'],
          [0.11, '#c2f9ff16'],
          [0.17, '#1e305003'],
          [0.62, '#94f4ff05'],
          [0.84, '#0a285029'],
          [0.903, '#f4faff25'],
          [0.947, '#fafaff5f'],
          [0.97, '#3864969d'],
          '#ffffffcd'
        )
      );
      line(300, 314, 309, 615, linear(0, 318, 0, 628, '#ffffffc2', '#ffffff0b', '#ffffff36'), 10);
      line(310, 319, 315, 557, linear(0, 316, 0, 504, '#ffffff55', '#ffffff00'), 3);
      line(658, 312, 651, 633, linear(0, 307, 0, 645, '#f6f7ffd9', '#c6c6ff33', '#eedfff8e'), 7);
      for (let i = 0; i < 15; i++) {
        const j = i % 3 === 0 ? 1 : 0,
          y = 343 + i * 20;
        line(628 - j * 20, y + 1, 646, y - 2, '#13203949', 5);
        line(628 - j * 20, y, 646, y - 3, '#f8fbfff2', 3);
      }
      g.restore();
      g.beginPath();
      g.moveTo(271, 280);
      g.lineTo(280, 646);
      g.bezierCurveTo(281, 691, 315, 699, 480, 699);
      g.bezierCurveTo(646, 699, 679, 691, 680, 646);
      g.lineTo(689, 280);
      stroke('#d2f3ffcf', 4);
      g.beginPath();
      g.ellipse(480, 668, 194, 21, 0, 0, pi);
      stroke('#f4feffaf', 5);
      g.beginPath();
      g.ellipse(480, 280, 211, 30, 0, 0, pi);
      stroke('#daeef3ae', 10);
      stroke('#fcfeff', 2.5);
      g.beginPath();
      g.ellipse(480, 278, 215, 32, 0, 0, full);
      stroke(linear(264, 0, 698, 0, '#ffffff', '#eaf9ff29', '#d0d2fdda', '#effbff'), 4);
      line(306, 298, 350, 304, '#fff', 4);
    }
    function liquid(y, c, ripple, deep = 664) {
      if (deep - y < 1) return;
      const col = linear(
        0,
        y,
        0,
        Math.max(y + 1, deep),
        color(c, '#dadfff', 0.16),
        c,
        color(c, '#0d214e', 0.31),
        color(c, '#0b1630', 0.08)
      );
      g.beginPath();
      g.moveTo(268, y);
      g.bezierCurveTo(360, y + ripple - 17, 490, y - ripple - 19, 692, y);
      g.lineTo(692, deep);
      g.bezierCurveTo(642, deep + 27, 316, deep + 27, 268, deep);
      g.closePath();
      fill(col);
      g.beginPath();
      g.moveTo(268, y);
      g.bezierCurveTo(365, y - 25 + ripple, 581, y - 30 - ripple, 692, y);
      g.bezierCurveTo(639, y + 28 + ripple * 0.5, 327, y + 28 - ripple * 0.5, 268, y);
      g.closePath();
      fill(
        linear(
          271,
          0,
          688,
          0,
          color(c, '#c6fbff', 0.55),
          color(c, '#e6faff', 0.3),
          color(c, '#cbdfff', 0.53)
        )
      );
      stroke('#ffffffa6', 2);
      g.beginPath();
      g.moveTo(316, y + 13);
      g.quadraticCurveTo(398, y + 22 - ripple * 0.4, 471, y + 19);
      stroke('#e5ffffa3', 2.6);
    }
    function bubble(x, y, r, c, alpha = 1) {
      if (r < 0.7 || alpha <= 0) return;
      g.save();
      g.globalAlpha *= alpha;
      oval(
        x,
        y,
        r,
        r,
        radial(
          x + r * 0.24,
          y + r * 0.25,
          r * 1.45,
          color(c, '#fff4d8', 0.42),
          c + '9f',
          color(c, '#122046', 0.28)
        ),
        '#f3fdff99',
        Math.min(2, r * 0.15)
      );
      oval(x - r * 0.31, y - r * 0.44, r * 0.32, r * 0.19, '#ffffffcd');
      g.restore();
    }
    function mark(x, y, text, accent, mirror = false) {
      g.save();
      const end = mirror ? 728 : 232,
        start = mirror ? 751 : 209;
      line(x, y, end, y, '#d1edf593', 2);
      oval(x, y, 6, 6, accent, ink, 2);
      line(end, y, start, y - 18, '#d1edf593', 2);
      const mid = mirror ? 827 : 133;
      rect(mid - 101, y - 68, 202, 60, '#06172ee8', 19, accent + '77', 1.6);
      label(text, mid, y - 39, 31, ink, 174, 600);
      g.restore();
    }
    function jar(t, c, powder, enter) {
      // Short tilted glass vial above the receiving beaker.
      g.save();
      g.translate(540 + 92 * (1 - enter), 218 - 35 * (1 - enter));
      g.rotate(-0.32 + (1 - enter) * 0.55);
      g.scale(0.82, 0.82);
      g.globalAlpha *= enter;
      g.beginPath();
      g.moveTo(0, -19);
      g.lineTo(40, -19);
      g.lineTo(65, -44);
      g.lineTo(177, -44);
      g.quadraticCurveTo(189, -44, 189, -30);
      g.lineTo(189, 30);
      g.quadraticCurveTo(189, 44, 177, 44);
      g.lineTo(65, 44);
      g.lineTo(40, 19);
      g.lineTo(0, 19);
      g.closePath();
      fill(linear(0, -44, 0, 44, '#abdeffa4', '#acd7ff35', '#ceeaff16', '#b7e6ff9c'));
      stroke('#d6f7ffdc', 3);
      g.save();
      g.clip();
      g.beginPath();
      g.moveTo(-2, -7);
      g.lineTo(175, -31 + t * 45);
      g.lineTo(186, 40);
      g.lineTo(1, 40);
      g.closePath();
      fill(linear(0, -35, 0, 41, c, color(c, '#f0f7fa', 0.13), color(c, '#192747', 0.25)));
      if (powder)
        for (let i = 0; i < 45; i++) oval(12 + rand(i) * 165, 19 + rand(i + 97) * 17, 2, 2, '#fff8');
      rect(64, -40, 119, 9, '#f3ffffb4', 5);
      rect(87, -24, 86, 3, '#fff6', 2);
      rect(65, 34, 116, 6, '#d6ecff97', 2);
      g.restore();
      oval(0, 0, 6, 21, '#d5f0ff55', '#edffffe6', 4);
      g.restore();
    }
    function dropStream(t, progress, st, et, top, c) {
      const open = smooth(t, st, st + 0.28),
        close = smooth(t, et, et + 0.27);
      if (!open || close === 1) return;
      g.save();
      g.beginPath();
      g.rect(320, 218 + (top - 202) * close, 250, Math.max(0, (top - 202) * (open - close)));
      g.clip();
      for (const [tone, size, off] of [
        [c, 25, 0],
        ['#f9ffff99', 4, -8],
        ['#ffffff65', 3, 7],
      ]) {
        g.beginPath();
        g.moveTo(544 + off, 218);
        g.bezierCurveTo(477 + off, 237, 442 + off, top * 0.72, 444 + off + Math.sin(t * 11) * 3, top + 8);
        stroke(tone, size);
      }
      g.restore();
      const amp = smooth(t, st + 0.24, st + 0.55) * (1 - smooth(t, et + 0.24, et + 0.68));
      g.save();
      g.globalAlpha *= amp;
      for (let i = 0; i < 3; i++) {
        const s = (t * 1.75 + i / 3) % 1;
        oval(444, top, 15 + s * 81, 2 + s * 11, null, rgba('246,254,255', 0.65 * (1 - s)), 2.3);
      }
      g.restore();
    }

    function grains(t, top, start, end, sand, dissolve, drift = 0, amount = 112) {
      for (let i = 0; i < amount; i++) {
        const age = t - (start + rand(i + 8) * (end - start));
        if (age < 0) continue;
        const pos = rand(i + 190),
          side = rand(i + 366);
        const flight = clamp(age / 0.48),
          after = Math.max(0, age - 0.48),
          down = smooth(after, 0, 1.1 + pos * 2.8);
        const x =
          543 -
          98 * flight +
          (rand(i + 65) - 0.5) * (19 + flight * 32 + down * 289) +
          drift +
          10 * Math.sin(after * 3 + i) * (1 - down);
        const y =
          218 + (top - 218) * flight ** 1.57 + (646 - top + side * 25 - Math.sin(pos * 7) * 4) * down;
        const f = dissolve ? 1 - smooth(after, 0.48 + side, 2.4 + pos * 1.4) : 1;
        if (!f) continue;
        const r = (2.6 + rand(i + 351) * 4.5) * f;
        const c = sand ? (i % 2 ? '#efb961' : '#b57947') : i % 4 ? '#ffffff' : '#c8e5ff';
        rect(x - r, y - r, r * 2, r * 1.63, c, r * 0.45, '#3d436765', 0.8);
      }
    }
    function dyeCloud(t, start, top, c, opacity = 1) {
      const f = smooth(t, start, start + 2),
        end = 1 - smooth(t, start + 3, start + 6);
      if (!f || !end) return;
      g.save();
      g.globalAlpha *= f * end * opacity;
      g.beginPath();
      g.rect(279, top + 2, 405, 662 - top);
      g.clip();
      for (let i = 0; i < 7; i++) {
        const x = 444 + Math.sin(i * 22 + t * 0.38) * 31;
        const bottom = top + (630 - top) * f * (0.68 + rand(i) * 0.32);
        const offset = (t - start) * 0.8 + i * 1.22;
        const twist = Math.sin(offset) * 91;
        g.beginPath();
        g.moveTo(444, top);
        g.bezierCurveTo(x + twist * 0.55, top + 60, x - twist * 1.1, bottom - 33, x + twist * 1.2, bottom);
        stroke(c + '50', 4 + rand(i) * 24);
        glow(x + twist * 1.2, bottom, 60, 36, c + 'cd');
      }
      g.restore();
    }
    function draw(c, time) {
      const t = Math.max(0, Math.min(duration, time)),
        k = c.kind;
      const [m1, m2, m3] = c.ids;
      const has = (...a) => a.includes(k);
      const a1 = 2,
        a2 = m3 ? 4.25 : 5.92,
        b1 = 4.91,
        b2 = 7.12;
      const p = smooth(t, a1 + 0.26, a2 + 0.28),
        extra = smooth(t, b1 + 0.26, b2 + 0.28);
      const layers = has('layer', 'salad', 'spectrum');
      const oil = k === 'salad' ? extra : p;
      const powder = !fluids[m2];
      const changing = has('pink', 'teal', 'blue', 'cloud', 'curd', 'spectrum');
      const start = k === 'spectrum' ? 6.16 : 2.32;
      const changed = smooth(t, start, start + 6.77);
      const c0 = fluids[m1],
        c1 = {
          pink: '#e51c73',
          teal: '#059ca6',
          blue: '#164ff4',
          cloud: '#bed2df',
          curd: '#ccaa65',
          spectrum: '#164ff4',
        }[k];
      const base = changing ? color(c0, c1, changed) : c0;
      const top = layers ? 493 - 123 * oil : 465 - p * (powder ? 25 : k === 'drop' ? 12 : 76);
      const ripple = Math.sin(t * 8) * 17 * smooth(t, 2, 3) * (1 - smooth(t, 6, 9));
      const fade = (a, b) => smooth(t, a - 0.55, a) * (1 - smooth(t, b + 0.05, b + 0.55));
      const solid = { sand: '#d99940', sugar: '#fcf2d9', salt: '#e7f7ff' }[m2] || '#daecf2';
      g.save();
      g.drawImage(plate, 0, 0);
      g.scale(scale, scale);
      g.lineCap = 'round';
      g.lineJoin = 'round';
      const zoom = 1 + 0.058 * smooth(t, 1.4, 6) - 0.042 * smooth(t, 8, 11);
      g.save();
      g.translate(480, 500);
      g.scale(zoom, zoom);
      g.translate(-480, -500);
      glassBack();
      g.save();
      body();
      g.clip();
      if (layers) {
        liquid(493, base, ripple * 0.25);
        if (oil > 0) liquid(top, fluids.oil, ripple, 491);
        for (let i = 0; i < 55; i++) {
          const age =
            t -
            ((k === 'salad' ? b1 : a1) +
              0.22 +
              rand(i + 5) * ((k === 'salad' ? b2 : a2) - (k === 'salad' ? b1 : a1)));
          if (age < 0) continue;
          const drift = clamp(age / (1.4 + rand(i + 80) * 3.4));
          const x = 446 + (rand(i + 62) - 0.4) * 290 * Math.sin(drift * 2.1),
            y = 488 + (49 + rand(i + 91) * 109) * Math.sin(drift * pi);
          bubble(x, y, (3 + rand(i + 139) * 12) * (1 - smooth(drift, 0.78, 1)), '#eca115');
        }
      } else liquid(top, base, ripple);
      if (has('pink', 'teal', 'blue', 'cloud', 'spectrum'))
        dyeCloud(t, start, k === 'spectrum' ? 495 : top, c1, k === 'cloud' ? 0.7 : 1);
      if (has('spectrum', 'drop')) {
        const a = k === 'drop' ? a1 : b1,
          e = k === 'drop' ? a2 : b2;
        for (let i = 0; i < 11; i++) {
          const age = t - (a + 0.22 + (i / 11) * (e - a));
          if (age < 0) continue;
          const f = smooth(age, 0, k === 'drop' ? 2.7 : 1.14);
          const x = 445 + Math.sin(i * 24.7) * 76 * f,
            y = top + f * ((k === 'drop' ? 644 + rand(i) * 12 : 525) - top);
          bubble(x, y, (7 + rand(i) * 10) * (k === 'drop' ? 1 : 1 - smooth(f, 0.7, 1)), '#133be3');
        }
      }
      if (k === 'gas') {
        const phase = smooth(t, 2.3, 3.3) * (1 - smooth(t, 8, 14.65));
        if (phase > 0) {
          glow(480, top + 50, 241, 175, rgba('242,255,253', phase * 0.62));
          for (let i = 0; i < 83; i++) {
            const s = (t * (0.27 + 0.43 * rand(i + 400)) + rand(i + 66)) % 1;
            const x = 311 + rand(i + 49) * 334 + Math.sin(i * 4 + t * 4) * 12;
            const y = 651 - (671 - top) * s;
            bubble(
              x,
              y,
              2 + rand(i + 7) * 10 * (0.44 + s),
              m1 === 'lemon' ? '#f9db74' : '#7be2e3',
              phase * (1 - smooth(s, 0.9, 1))
            );
          }
          for (let i = 0; i < 46; i++) {
            const x = 304 + rand(i + 144) * 345,
              y = top - 2 - 28 * rand(i + 8) * phase + 7 * Math.sin(i + t * 4);
            bubble(x, y, (3 + rand(i + 111) * 10) * phase, '#caf4fb', phase * 0.93);
          }
        }
      }
      if (k === 'curd') {
        const f = smooth(t, 3.1, 9);
        for (let i = 0; i < 115; i++) {
          const u = rand(i + 144),
            x = 319 + u * 314 + Math.sin(i + t * 0.73) * 6;
          const y = top + 18 + rand(i + 13) * (625 - top) - 30 * Math.sin(u * 17.4) * f;
          const s = f * (3 + 13 * rand(i + 75));
          oval(x, y, s, s * 0.72, '#fff6da', '#fffceb71', 2);
        }
      }
      if (k === 'cloud' || k === 'dissolve' || k === 'filter' || k === 'salad') {
        const f = smooth(t, 2.5, 6) * (k === 'cloud' ? 1 : 1 - smooth(t, 7, 10.7));
        if (f > 0)
          for (let j = 0; j < 84; j++) {
            const x = 303 + rand(j + 83) * 346 + 11 * Math.sin(t * 1.8 + 3 * j),
              y =
                (layers ? 500 : top + 14) +
                rand(j + 120) * (layers ? 136 : 187) +
                7 * Math.sin(t + j * 2.67);
            oval(x, y, 1.1 + rand(j + 56) * 3, 1.8, rgba('229,253,255', 0.65 * f));
          }
      }
      g.restore();
      if (k === 'float') {
        const f = smooth(t, 2.15, 2.93);
        if (t > 1.47) {
          const size = (1 - smooth(t, 6.6, 15) * 0.67) * smooth(t, 1.47, 2.13) * 100;
          const dy =
            f * (top - 218) + size * 0.3 * f + Math.sin(t * 4.4) * 23 * fade(3, 4) + 4 * Math.sin(t * 2);
          g.save();
          g.translate(490 + 43 * (1 - f) + 15 * Math.sin(t * 0.36), 218 + dy);
          g.rotate(-0.28 + Math.sin(t * 1.6) * 0.15);
          rect(
            -size / 2,
            -size / 2,
            size,
            size,
            linear(-50, -40, 37, 37, '#fcffff', '#9fe9fff2', '#8fb9d0ab', '#a9fffde9'),
            size * 0.16,
            '#fff9',
            2
          );
          line(-size * 0.35, -size * 0.32, size * 0.27, -size * 0.32, '#fff9', 4);
          g.restore();
        }
      } else {
        if (powder) grains(t, top, a1, a2, m2 === 'sand', k !== 'sink', 0, 92);
        else if (!has('drop')) dropStream(t, p, a1, a2, top, fluids[m2]);
        if (m3 === 'sand') grains(t, top, b1, b2, true, false);
        if (m3 === 'oil') dropStream(t, extra, b1, b2, top, fluids.oil);
        if (has('drop', 'spectrum')) {
          const a = k === 'drop' ? a1 : b1,
            e = k === 'drop' ? a2 : b2;
          for (let i = 0; i < 11; i++) {
            const f = (t - (a + (i * (e - a)) / 11)) / 0.29;
            if (f < 0 || f > 1) continue;
            bubble(543 - 98 * f, 218 + (top - 218) * f * f, 11, '#174df4');
          }
        }
        if (fade(a1, a2) > 0) jar(p, fluids[m2] || solid, powder, fade(a1, a2));
        if (m3 && fade(b1, b2) > 0) jar(extra, fluids[m3] || '#d99940', !fluids[m3], fade(b1, b2));
      }
      glassFront();
      g.restore();
      g.save();
      g.globalAlpha = smooth(t, 7.15, 8.2);
      if (layers) {
        mark(563, 427, 'الزيت', gold, true);
        mark(382, 593, m1 === 'vinegar' ? 'الخلّ' : k === 'salad' ? 'المحلول' : 'الماء', ice);
      } else if (k === 'gas') mark(567, 492, 'فقاعات', mint, true);
      else if (k === 'sink' || k === 'filter')
        mark(363, 649, c.id === 'crystals' ? 'السكّر' : 'الرمل', gold);
      else if (k === 'curd') mark(583, 494, 'خثرات', gold, true);
      else if (k === 'drop') mark(485, 649, 'قطرات', ice);
      else if (k === 'float') mark(490, top + 20, 'الثلج', ice);
      else if (has('teal', 'pink'))
        mark(575, 551, k === 'pink' ? 'حمضي' : 'قاعدي', k === 'pink' ? '#ffaac6' : mint, true);
      else if (k === 'dissolve' || k === 'cloud') mark(389, 580, k === 'cloud' ? 'معلّق' : 'محلول', ice);
      g.restore();
      rect(47, 36, 13, 13, mint, 4);
      label('IH  /  LAB', 78, 42, 21, '#c9e7ff', 200, 600, 'ltr', 'left');
      label('محاكاة تعليمية', 913, 42, 25, '#c1e2f7', 356, 500, 'rtl', 'right');
      label(c.name.split(' + ').join(' مع '), 480, 94, 43, ink, 858, 700);
      const first = t < 2.35,
        final = t >= 8.7;
      const title = first ? 'قبل المزج' : final ? c.title : 'أثناء المزج';
      const sub = first ? 'راقب ما يحدث داخل الكأس' : final ? c.cause : c.observation;
      const a = 1 - 0.62 * Math.max(0, 1 - Math.abs(t - (t < 5 ? 2.35 : 8.7)) / 0.23);
      g.globalAlpha = a;
      label(title, 480, 800, 49, mint, 902, 700);
      label(sub, 480, 872, 39, ink, 882, 500);
      g.globalAlpha = 1;
      for (const [l, r] of [
        [0, 2.35],
        [2.35, 8.7],
        [8.7, 15],
      ]) {
        const x = 908 - (l / 15) * 856,
          d = ((r - l) * 856) / 15 - 7;
        rect(x - d, 925, d, 5, '#23405a', 2);
        const done = d * clamp((t - l) / (r - l));
        if (done > 0) rect(x - done, 925, done, 5, mint, 2);
      }
      g.restore();
    }
    return { draw };
  }
  return { create, duration };
})();
if (typeof module !== 'undefined') module.exports = ExperimentFilm;
