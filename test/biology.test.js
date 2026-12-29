'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'),
  path = require('node:path');
const { models, movies, parts, points, chapters } = require('../assets/bio/content');
const read = (name) => fs.readFileSync(path.join(__dirname, '..', name));
test('each 3D model has a fallback, Arabic teaching text and a matching lesson', () => {
  assert.equal(Object.keys(models).length, 5);
  for (const [id, [title, name, caption, list]] of Object.entries(models)) {
    assert.ok(title && name && caption && movies[id]);
    assert.equal(read('assets/bio/' + id + '.webp').toString('ascii', 8, 12), 'WEBP');
    for (const tag of list.split(' ')) {
      assert.ok(parts[tag][0] && parts[tag][1] && points[id][tag].every((n) => n > 0 && n < 1));
    }
  }
  assert.ok(!models.animal[3].includes('wall'));
  assert.ok(!models.onion[3].includes('chloro'));
});
test('all narrated lessons have fast start MP4 and WebM alternates', () => {
  assert.equal(Object.keys(movies).length, 7);
  assert.equal(chapters.length, 7);
  for (const id in movies) {
    const file = read('assets/bio/' + id + '.mp4');
    const pos = file.indexOf('moov');
    assert.ok(pos >= 0 && pos < file.indexOf('mdat'), id);
    assert.ok(file.includes('soun') && file.includes('vide') && file.includes('avcC'));
    const webm = read('assets/bio/' + id + '.webm').subarray(0, 8192);
    assert.ok(webm.includes('V_VP9') && webm.includes('A_OPUS'));
  }
});
test('the portrait microscope lesson is available with captions and a direct MP4 download', () => {
  assert.equal(movies.microscope[2], 79);
  assert.equal(Object.keys(movies)[0], 'microscope');
  for (const name of ['microscope', 'microscope-poster']) {
    assert.equal(read('assets/bio/' + name + '.webp').toString('ascii', 8, 12), 'WEBP');
  }
  const captions = read('assets/bio/microscope.vtt').toString();
  assert.match(captions, /^WEBVTT/);
  assert.match(captions, /المجهر الضوئي/);
  assert.match(captions, /أربعمئة/);
  assert.match(read('biology.html').toString(), /href="download\/microscope\.mp4" download/);
  assert.match(read('server.js').toString(), /app\.get\('\/download\/microscope\.mp4'/);
});
test('biology is public and present in the guest and student navigation', () => {
  assert.match(read('index.html').toString(), /href="biology"/);
  assert.match(read('assets/portal.js').toString(), /data-act="biology"/);
  assert.match(read('server.js').toString(), /'biology'/);
  assert.match(read('biology.html').toString(), /id="cellCanvas"/);
});
test('all 36 projected angles have a matching hotspot per part on devices without WebGL', () => {
  const map = JSON.parse(read('assets/bio/angles.json'));
  for (const [key, model] of Object.entries(models)) {
    const sheet = read('assets/bio/turn-' + key + '.webp');
    assert.equal(sheet.toString('ascii', 8, 12), 'WEBP');
    assert.equal(map[key].length, 36);
    for (const angle of map[key]) {
      for (const name of model[3].split(' ')) {
        assert.equal(angle[name].length, 2);
        assert.ok(angle[name].every((n) => Number.isFinite(n) && n > 0 && n < 1));
      }
    }
  }
});
