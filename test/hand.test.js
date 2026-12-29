'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { gunzipSync } = require('node:zlib');
const { demo, project, smooth, motion, tween, draw } = require('../assets/hand/anatomy');
const HandBudget = require('../assets/hand/tracker');
const read = (file) => fs.readFileSync(path.resolve(__dirname, '..', file));
test('guest, student, search and biology expose the camera entry, with the heavy model loaded on demand', () => {
  for (const page of ['index.html', 'biology.html'])
    assert.match(read(page).toString(), /href="hand\?camera=1"/);
  assert.match(read('server.js').toString(), /'hand',/);
  assert.match(read('assets/portal.js').toString(), /data-act="hand"/);
  assert.match(read('assets/studio.js').toString(), /location.assign\('hand\?camera=1'\)/);
  const html = read('hand.html').toString();
  assert.doesNotMatch(html, /vendor\/|https?:\/\//);
  assert.match(html, /id="camera"\s+hidden\s+muted\s+playsinline/);
  assert.equal(html.match(/data-layer="/g).length, 3);
  assert.match(html, /id="lite"/);
});
test('analysis preserves aspect ratio and adapts without rapidly switching profiles', () => {
  const budget = new HandBudget();
  assert.deepEqual(budget.size(960, 720), [512, 384]);
  assert.deepEqual(budget.size(720, 960), [384, 512]);
  assert.deepEqual(budget.size(240, 320), [240, 320]);
  assert.deepEqual(budget.size(1920, 1080), [512, 288]);
  for (let i = 0; i < 6; i++) budget.measure(92);
  assert.equal(budget.simple, false);
  budget.measure(90);
  assert.equal(budget.simple, true);
  assert.deepEqual(budget.size(960, 720), [384, 288]);
  for (let i = 0; i < 25; i++) budget.measure(48);
  assert.equal(budget.simple, true);
  for (let i = 0; i < 25; i++) budget.measure(21);
  assert.equal(budget.simple, false);
  budget.light = true;
  assert.deepEqual(budget.size(960, 720), [352, 264]);
  assert(budget.interval(true, true) > budget.interval(true, false));
  assert(budget.interval(false, false) > budget.interval(true, false));
  assert.equal(budget.simple, true);
});
test('short motion blends remain bounded and reset when a hand moves far or returns', () => {
  const a = demo(368, 423, 0);
  const move = (x) => a.map((p) => ({ ...p, x: p.x + x }));
  const b = move(12),
    pose = motion(a, b, 85);
  const xs = [0, 18, 36, 55, 150].map((t) => tween(a, pose, t)[8].x);
  assert(xs[0] > a[8].x && xs[0] < b[8].x);
  assert(xs[0] < xs[1] && xs[1] < xs[2] && xs[2] <= xs[3]);
  assert(xs[3] < b[8].x + 5 && xs[3] === xs[4]);
  const jump = move(285);
  assert.equal(tween(a, motion(a, jump, 28), 0), jump);
  assert.equal(tween(a, motion(a, b, 350), 0), b);
  assert.equal(tween(null, motion(null, b, 0), 0), b);
  assert.deepEqual(tween(a, motion(a, a, 32), 95), a);
});
test('aspect-fit coordinates account for letterboxing and selfie mirroring', () => {
  const marks = Array.from({ length: 21 }, () => ({ x: 0.2, y: 0.75, z: -0.1 }));
  const rear = project(marks, 640, 480, 360, 540, false);
  const front = project(marks, 640, 480, 360, 540, true);
  assert.deepEqual(rear[0], { x: 72, y: 337.5, z: -36 });
  assert.deepEqual(front[0], { x: 288, y: 337.5, z: -36 });
  assert.deepEqual(project(marks, 480, 640, 540, 360, false)[0], { x: 189, y: 270, z: -27 });
  assert.equal(project([], 640, 480, 360, 540, false), null);
  assert.equal(project(marks, 0, 0, 360, 540, true), null);
});
test('hand reacquisition clears stale points and smoothing reduces jitter', () => {
  const old = demo(375, 404, 0),
    p = old.map((v) => ({ ...v, x: v.x + 1 }));
  const next = smooth(old, p, 30);
  assert(next[4].x > old[4].x && next[4].x < p[4].x);
  assert.equal(smooth(old, null, 32), null);
  assert.equal(smooth(old, p, 450), p);
  const other = p.map((v) => ({ ...v, x: v.x + 300 }));
  assert.equal(smooth(old, other, 40), other);
});
test('all 21 points articulate and layers can be drawn independently without invalid coordinates', () => {
  const flat = demo(375, 410, 0),
    bent = demo(375, 410, 1);
  assert.equal(flat.length, 21);
  for (const tip of [4, 8, 12, 16, 20]) assert.notEqual(flat[tip].y, bent[tip].y);
  let calls = 0;
  const context = new Proxy(
    { globalAlpha: 1, createLinearGradient: () => ({ addColorStop() {} }) },
    {
      get(obj, key) {
        return (
          obj[key] ||
          ((...args) => {
            calls++;
            assert.ok(args.every(Number.isFinite));
          })
        );
      },
    }
  );
  for (const layer of ['bones', 'muscles', 'nerves']) {
    calls = 0;
    for (const points of [flat, bent, Array(21).fill(flat[0])])
      draw(context, points, { [layer]: true }, false);
    const detail = calls;
    calls = 0;
    for (const points of [flat, bent, Array(21).fill(flat[0])])
      draw(context, points, { [layer]: true }, false, true);
    assert.ok(calls > 10 && calls < detail, layer);
  }
});
test('both local browser runtimes decompress to WebAssembly and the hand model is bundled', () => {
  for (const name of ['vision_wasm_internal', 'vision_wasm_nosimd_internal']) {
    const data = gunzipSync(read('assets/hand/vendor/' + name + '.wasm.gz'));
    assert.equal(data.subarray(0, 4).toString(), '\x00asm');
    assert.ok(read('assets/hand/vendor/' + name + '.js').length > 10000);
  }
  const model = read('assets/hand/vendor/hand_landmarker.task');
  const compressed = read('assets/hand/vendor/hand_landmarker.task.gz');
  assert.equal(model.length, 7819105);
  assert(compressed.length < model.length);
  assert.deepEqual(gunzipSync(compressed), model);
});
