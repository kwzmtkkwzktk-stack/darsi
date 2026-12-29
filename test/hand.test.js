'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { gunzipSync } = require('node:zlib');
const { demo, project, smooth, draw } = require('../assets/hand/anatomy');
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
    assert.ok(calls > 10, layer);
  }
});
test('both local browser runtimes decompress to WebAssembly and the hand model is bundled', () => {
  for (const name of ['vision_wasm_internal', 'vision_wasm_nosimd_internal']) {
    const data = gunzipSync(read('assets/hand/vendor/' + name + '.wasm.gz'));
    assert.equal(data.subarray(0, 4).toString(), '\x00asm');
    assert.ok(read('assets/hand/vendor/' + name + '.js').length > 10000);
  }
  assert.equal(read('assets/hand/vendor/hand_landmarker.task').length, 7819105);
});
