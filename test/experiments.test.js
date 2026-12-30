'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs');
const { cases, materials, parse, matches, resolve } = require('../assets/experiments/catalog.js');
const film = require('../assets/experiments/film.js');
const read = (p) => fs.readFileSync(path.join(__dirname, '..', p));

test('typed Arabic, Iraqi requests and formulas resolve to the correct experiment', () => {
  for (const [input, id] of Object.entries({
    'ادمج المي والزيت': 'layers',
    'أدمج الماء والزيت النباتي': 'layers',
    'ماء و زيت، ادمجهن': 'layers',
    'اخلطلي المي ويه السكر': 'syrup',
    'مي ويا ملح': 'brine',
    'شنو يصير اذا خلطت المي والملح؟': 'brine',
    'مَاءٌ + مِلْحُ الطَّعَامِ': 'brine',
    'mix NaCl and H₂O': 'brine',
    'مي وملح ورمل': 'filter',
    'أريد أدمج المي + الزيت + الملح': 'salad',
    'water + oil + food coloring': 'spectrum',
    'vinegar + NaHCO₃': 'fizz',
    'امزج الخل مع صودا الخبز': 'fizz',
    'عصير الملفوف الأحمر، عصير الليمون': 'rose',
    'حليب وخل': 'curds',
    'زيت زيتون و سكر': 'crystals',
    'ice with water': 'floating',
    'ملون غذائي وزيت': 'drops',
    'h2o + C12H22O11': 'syrup',
    'ماذا يحدث عند مزج الماء مع نشا الذرة؟': 'suspension',
  }))
    assert.equal(parse(input).clip?.id, id, input);
});
test('no partial matches or inferred results for incomplete, repeated or unlisted mixtures', () => {
  for (const input of [
    '',
    'املأ',
    'oil',
    'زيت + زيت نباتي',
    'ثلج + رمل',
    'مي + ملح + مادة مجهولة',
    'ماء وملح وشي ثاني',
    'زيت ومي وملح ورمل',
    'ماء أو زيت',
    'شرب ماء وزيت',
    'ماء وزيت +',
    'ماء + كلوريد البوتاسيوم',
    'H2O2 + NaCl',
    'ماء + سكر <img>',
    'a'.repeat(5000),
  ]) {
    const result = parse(input);
    assert(result.error, input);
    assert(!result.clip, input);
  }
});
test('the material picker only offers combinations with a matching film, in every order', () => {
  assert.equal(cases.length, 20);
  assert.equal(Object.keys(materials).length, 13);
  assert.equal(new Set(cases.map((c) => c.id)).size, cases.length);
  const permutations = (a) =>
    a.length < 2 ? [a] : a.flatMap((k) => permutations(a.filter((i) => i !== k)).map((t) => [k, ...t]));
  for (const key of Object.keys(materials)) assert(matches([key]).length);
  for (const c of cases) {
    assert.match(c.id, /^[a-z]+$/);
    assert.equal(new Set(c.ids).size, c.ids.length);
    assert([2, 3].includes(c.ids.length));
    assert(c.cause && c.observation && c.detail.length > 40);
    for (const order of permutations(c.ids)) {
      assert.equal(resolve(order), c);
      assert.equal(parse(order.map((k) => materials[k][0]).join(' + ')).clip, c);
      assert(matches(order.slice(0, -1)).includes(c));
    }
  }
});
test('every downloadable file is a fast-start H.264 MP4 with a 15 second timeline', () => {
  assert.equal(film.duration, 15);
  for (const c of cases) {
    const bytes = read('assets/experiments/' + c.id + '.mp4');
    assert.equal(bytes.toString('ascii', 4, 8), 'ftyp');
    assert(bytes.length < 820000);
    const moov = bytes.indexOf('moov');
    assert(moov > 0 && moov < bytes.indexOf('mdat'));
    assert(bytes.includes('avc1'));
    const i = bytes.indexOf('mvhd');
    assert(i > moov);
    assert.equal(bytes[i + 4], 0);
    assert.equal(bytes.readUInt32BE(i + 20) / bytes.readUInt32BE(i + 16), film.duration, c.id);
  }
});
test('experiments are directly linked, searchable, and only loaded on their own page', () => {
  assert.match(read('server.js').toString(), /'experiments',/);
  assert.match(read('index.html').toString(), /href="experiments"/);
  assert.match(read('assets/portal.js').toString(), /data-act="experiments"/);
  assert.match(read('assets/portal.js').toString(), /experiments: '.*دمج/);
  assert.match(read('assets/studio.js').toString(), /location.assign\('experiments'\)/);
  for (const page of ['index.html', 'ibn_alhaytham_student_portal.html'])
    assert(!read(page).includes('/experiments/'));
  const html = read('experiments.html').toString();
  for (const file of ['catalog.js', 'film.js', 'style.css', 'app.js'])
    assert(html.includes('assets/experiments/' + file));
  assert(!html.includes('.mp4'));
  const app = read('assets/experiments/app.js').toString();
  assert.doesNotMatch(app, /\bfetch\s*\(|\bapi\s*\(/);
});
