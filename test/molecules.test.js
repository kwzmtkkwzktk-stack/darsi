'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { elements, molecules } = require('../assets/molecule-data');
const read = (name) => fs.readFileSync(path.join(__dirname, '..', name), 'utf8');

test('every model has a distinct public link, the right atoms and the correct bond order', () => {
  const expected = {
    h2o: ['HHO', 2, 1, 104.5],
    co2: ['COO', 2, 2, 180],
    ch4: ['CHHHH', 4, 1, 109.5],
    nh3: ['HHHN', 3, 1, 107],
    o2: ['OO', 1, 2, null],
    n2: ['NN', 1, 3, null],
  };
  assert.deepEqual(molecules.map((m) => m.id).sort(), Object.keys(expected).sort());
  for (const model of molecules) {
    const [symbols, count, order, angle] = expected[model.id];
    assert.equal(
      model.atoms
        .map((atom) => atom[0])
        .sort()
        .join(''),
      symbols
    );
    assert.ok(model.atoms.every(([s]) => Object.hasOwn(elements, s)));
    assert.equal(model.bonds.length, count);
    assert.equal(model.angle, angle);
    for (const [index, bond] of model.bonds.entries()) assert.deepEqual(bond, [0, index + 1, order]);
    assert.equal(new Set(model.answers).size, 3);
    assert.ok(model.answers[model.correct] && model.question && model.why);
  }
});
test('3D coordinates recover every displayed angle, including atoms behind the viewing plane', () => {
  for (const model of molecules.filter((m) => m.angle)) {
    const arms = model.atoms.slice(1).map((a) => a.slice(1));
    for (const [i, a] of arms.entries()) {
      assert.ok(Math.abs(Math.hypot(...a) - 1) < 1e-6);
      for (const b of arms.slice(i + 1)) {
        const dot = a.reduce((sum, c, k) => sum + c * b[k], 0);
        const degrees = (Math.acos(Math.max(-1, Math.min(1, dot))) * 180) / Math.PI;
        assert.ok(Math.abs(degrees - model.angle) < 0.05, model.name);
      }
    }
  }
});
test('the film, guest entry and student portal share one lab and load dependencies in order', () => {
  for (const page of ['index.html', 'ibn_alhaytham_student_portal.html']) {
    const html = read(page);
    let previous = -1;
    for (const file of [
      'molecule-data.js',
      'molecule-view.js',
      'lab.js',
      page === 'index.html' ? 'login.js' : 'portal.js',
    ]) {
      const pos = html.indexOf('assets/' + file);
      assert.ok(pos > previous, file);
      previous = pos;
    }
    assert.match(html, /assets\/lab\.css/);
  }
  const movie = read('assets/intro.js');
  assert.match(movie, /moleculeLab\.open/);
  assert.match(read('assets/login.js'), /moleculeLab\.open/);
  assert.match(read('assets/studio.js'), /moleculeLab\.open/);
  const sprites = fs.readFileSync(path.join(__dirname, '../assets/film-scenes.webp'));
  assert.equal(sprites.toString('ascii', 8, 12), 'WEBP');
});
