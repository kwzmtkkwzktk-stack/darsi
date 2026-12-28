'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { elements, molecules, find, measure } = require('../assets/molecule-data');
const read = (name) => fs.readFileSync(path.join(__dirname, '..', name), 'utf8');

test('the original six analytic models retain their public IDs, atoms and bond orders', () => {
  const expected = {
    h2o: ['HHO', 2, 1, 104.5],
    co2: ['COO', 2, 2, 180],
    ch4: ['CHHHH', 4, 1, 109.5],
    nh3: ['HHHN', 3, 1, 107],
    o2: ['OO', 1, 2, null],
    n2: ['NN', 1, 3, null],
  };
  const basic = molecules.filter((m) => m.group === 'أساسية');
  assert.deepEqual(basic.map((m) => m.id).sort(), Object.keys(expected).sort());
  for (const model of basic) {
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
      'conformers.js',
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

test('complete structures have valid formulas, coordinates, valence, labels, unique links and questions', () => {
  const valences = { C: 4, H: 1, N: 3, O: 2, F: 1, S: 2, Cl: 1 };
  assert.ok(molecules.length >= 64);
  assert.equal(molecules.filter((m) => m.shape === 'حمض أميني').length, 20);
  assert.deepEqual(
    find('C6H12O6').map((m) => m.id).sort(),
    ['fructose', 'galactose', 'glucose'],
  );
  assert.equal(new Set(molecules.map((m) => m.id)).size, molecules.length);
  for (const m of molecules) {
    assert.match(m.id, /^[a-z0-9]+$/);
    const expected = {},
      actual = {},
      seen = new Set(),
      reached = new Set([0]);
    for (const [, s, n] of m.formula.normalize('NFKC').matchAll(/([A-Z][a-z]?)(\d*)/g))
      expected[s] = Number(n || 1);
    const val = m.atoms.map(([s, x, y, z]) => {
      assert.ok(elements[s] && [x, y, z].every(Number.isFinite));
      actual[s] = (actual[s] || 0) + 1;
      return valences[s];
    });
    assert.deepEqual(actual, expected, m.id);
    for (const [i, j, count] of m.bonds) {
      assert.ok(i !== j && m.atoms[i] && m.atoms[j] && [1, 2, 3].includes(count), m.id);
      const pair = [i, j].sort().join('/');
      assert.ok(!seen.has(pair));
      seen.add(pair);
      val[i] -= count;
      val[j] -= count;
      const length = parseFloat(measure(m, [i, j]));
      assert.ok(length > 0.65 && length < 2.05, m.id);
    }
    for (let k = 0; k < m.atoms.length; k++)
      for (const [i, j] of m.bonds) {
        if (reached.has(i) || reached.has(j)) {
          reached.add(i);
          reached.add(j);
        }
      }
    assert.equal(reached.size, m.atoms.length);
    assert.ok(
      val.every((v) => v === 0),
      m.id
    );
    assert.ok(m.question && m.answers[m.correct] && m.why && m.note && m.mass > 0);
    assert.equal(new Set(m.answers).size, 3);
    assert.ok(find(m.english).some((it) => it.id === m.id));
  }
});
test('formula subscripts, keyboard and Arabic numerals, categories, isomers and 3D measurements', () => {
  for (const q of ['غلوكوز', 'جلوكوز', 'Glucose', 'C6H12O6', 'c٦h١٢o٦', 'C₆H₁₂O₆'])
    assert.equal(find(q)[0].id, 'glucose');
  assert.equal(find('Glucose', 'أساسية').length, 0);
  assert.equal(find('H2O')[0].id, 'h2o');
  assert.deepEqual(
    find('C4H10')
      .slice(0, 2)
      .map((m) => m.id),
    ['butane', 'isobutane']
  );
  assert.equal(find('XYZ').length, 0);
  const h2o = molecules[0];
  assert.equal(measure(h2o, [1, 0, 2]), '104.5°');
  assert.equal(measure(h2o, [1, 0]), '0.96 Å');
  assert.equal(measure(find('co2')[0], [1, 0, 2]), '180.0°');
  assert.equal(find('glucose')[0].mass, '180.16');
});
