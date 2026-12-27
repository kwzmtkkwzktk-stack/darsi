'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs');
const read = (name) => fs.readFileSync(path.join(__dirname, '..', name));
const film = read('assets/department.mp4');

// Check MP4 track handlers directly so CI doesn't need FFmpeg installed.
function boxes(bytes) {
  const result = [];
  for (let i = 0; i < bytes.length;) {
    const length = bytes.readUInt32BE(i);
    assert.ok(length >= 8 && i + length <= bytes.length);
    result.push({ type: bytes.toString('ascii', i + 4, i + 8), payload: bytes.subarray(i + 8, i + length) });
    i += length;
  }
  return result;
}
const inside = (box, type) => boxes(box).find((b) => b.type === type).payload;
test('intro is a fast-start MP4 with one video track and no audio', () => {
  const layout = boxes(film).map((b) => b.type);
  assert.ok(layout.indexOf('moov') >= 0 && layout.indexOf('moov') < layout.indexOf('mdat'));
  const movie = inside(film, 'moov');
  const handlers = boxes(movie)
    .filter((b) => b.type === 'trak')
    .map((track) => inside(inside(track.payload, 'mdia'), 'hdlr').toString('ascii', 8, 12));
  assert.deepEqual(handlers, ['vide']);
  const header = inside(movie, 'mvhd');
  assert.equal(header[0], 0);
  assert.equal(header.readUInt32BE(16) / header.readUInt32BE(12), 45);
});
test('the public and authenticated pages include the player and replay controls', () => {
  for (const [page, script] of [
    ['index', 'login'],
    ['ibn_alhaytham_student_portal', 'portal'],
  ]) {
    const html = read(page + '.html').toString();
    assert.match(html, /assets\/intro\.css/);
    assert.match(html, /assets\/intro\.js/);
    assert.match(read('assets/' + script + '.js').toString(), /departmentFilm\.welcome\(\)/);
  }
  assert.match(read('assets/login.js').toString(), /departmentFilm\.replay/);
  assert.match(read('assets/studio.js').toString(), /departmentFilm\.replay/);
  assert.match(read('assets/intro.js').toString(), /muted playsinline/);
  assert.ok(read('assets/department.webp').length > 0);
});
