'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs');
const { Game, readSave, byId } = require('../assets/shield/engine.js');
const { questions, subjects } = require('../assets/shield/bank.js');
const read = (p) => fs.readFileSync(path.join(__dirname, '..', p));
const create = () => new Game(readSave(null));
const wrong = (g) => (g.right + 1) % 3;
test('all 60 original questions have distinct options and an explanation', () => {
  assert.equal(questions.length, 60);
  assert.equal(byId.size, 60);
  assert.equal(new Set(questions.map((q) => q.ask)).size, 60);
  for (const q of questions) {
    assert.equal(q.options.length, 3);
    assert.equal(new Set(q.options).size, 3);
    assert(q.options.includes(q.answer));
    assert(subjects[q.subject] && q.why.length > 20);
  }
});
test('each nine-question run covers the selected subject or a balanced mix', () => {
  const g = create();
  for (let i = 0; i < 20; i++) {
    for (const topic of Object.keys(subjects)) {
      assert(g.start(topic));
      assert.equal(new Set(g.deck).size, 9);
      if (topic === 'mix') {
        for (const key of Object.keys(subjects).slice(1)) {
          const n = g.deck.filter((q) => q.subject === key).length;
          assert(n >= 2 && n <= 3);
        }
      } else assert(g.deck.every((q) => q.subject === topic));
    }
  }
  assert(!g.start('invalid'));
  assert(!g.start('mix', 'review'));
});
test('pause, repeated touches, invalid indices and radar cannot reveal or score the right answer twice', () => {
  const g = create();
  g.start();
  assert(g.hideOne());
  assert.notEqual(g.right, g.hiddenIndex);
  assert(!g.hideOne());
  assert(!g.answer(g.hiddenIndex));
  assert(!g.answer(3));
  assert(!g.answer(-1));
  g.paused = true;
  g.tick(400);
  assert.equal(g.remaining, g.limit);
  assert(!g.answer(g.right));
  g.paused = false;
  assert(g.answer(g.right));
  assert(!g.answer(g.right));
  g.tick(999);
  assert.equal(g.score, 100);
  assert.equal(g.armor, 3);
  for (let i = 0; i < 2; i++) {
    g.advance();
    assert(g.answer(g.right));
  }
  assert(g.radar);
  assert.equal(g.score, 345);
});
test('time pressure, failing a mission and untimed correction of missed questions', () => {
  const g = create();
  g.start('analysis');
  g.tick(g.limit + 1);
  assert.equal(g.log[0].picked, null);
  assert.equal(g.armor, 2);
  g.advance();
  assert(g.answer(wrong(g)));
  g.advance();
  assert(g.answer(wrong(g)));
  g.advance();
  assert.equal(g.phase, 'end');
  assert.equal(g.win, false);
  assert.equal(g.saved.wrong.length, 3);
  const copy = new Game(readSave(JSON.stringify(g.saved)));
  assert(copy.start('mix', 'review'));
  for (let i = 0; i < 3; i++) {
    copy.tick(1000);
    assert.equal(copy.phase, 'question');
    copy.answer(copy.right);
    copy.advance();
  }
  assert.equal(copy.phase, 'end');
  assert.equal(copy.correct, 3);
  assert.equal(copy.saved.wrong.length, 0);
  assert.equal(copy.saved.best.mix, 0);
});
test('battle has two real-time attacks, extra time for correct answers, capped repairs and one high score', () => {
  const g = create();
  g.start('organic');
  g.answer(wrong(g));
  g.advance();
  for (let i = 1; i < 9; i++) {
    assert(g.answer(g.right));
    g.advance();
    if (i === 2 || i === 5) {
      assert.equal(g.phase, 'intermission');
      g.launch();
      assert.equal(g.phase, 'raid');
      assert.equal(g.remaining, i === 2 ? 13 : 11);
      g.paused = true;
      g.tick(600);
      assert(!g.strike());
      g.paused = false;
      if (i === 2) {
        assert.equal(g.armor, 2);
        for (let j = 0; j < 4; j++) assert(g.strike());
        assert(!g.strike());
        assert.equal(g.armor, 3);
      } else {
        g.strike();
        g.tick(100);
        assert.equal(g.armor, 3);
      }
      assert.equal(g.phase, 'secured');
      g.nextWave();
    }
  }
  assert.equal(g.phase, 'end');
  assert.equal(g.win, true);
  assert(g.record);
  assert.equal(g.correct, 8);
  assert.equal(g.saved.best.organic, 1255);
  assert.equal(g.saved.best.mix, 0);
  g.start('organic', 'training');
  for (let i = 0; i < 9; i++) {
    g.tick(1000);
    g.answer(wrong(g));
    g.advance();
  }
  assert.equal(g.armor, 3);
  assert.equal(g.phase, 'end');
  assert.equal(g.saved.best.organic, 1255);
});
test('device progress accepts only known questions, subjects and valid points', () => {
  const id = questions[0].id;
  const g = readSave(
    JSON.stringify({ wrong: [id, id, 'unlisted', null], best: { mix: -9, biology: 4000, analysis: 120 } })
  );
  assert.deepEqual(g.wrong, [id]);
  assert.equal(g.best.analysis, 120);
  assert.equal(g.best.mix, 0);
  assert.equal(g.best.biology, 0);
  assert.deepEqual(readSave('{bad json'), readSave(null));
});
test('game runs from both portal entries and locally bundled assets with no extra homepage loads', () => {
  assert.match(read('server.js').toString(), /'shield',/);
  assert.match(read('index.html').toString(), /href="shield"/);
  assert.match(read('assets/portal.js').toString(), /data-act="shield"/);
  assert.match(read('assets/studio.js').toString(), /location.assign\('shield'\)/);
  for (const page of ['index.html', 'ibn_alhaytham_student_portal.html'])
    assert.doesNotMatch(read(page).toString(), /assets\/shield\//);
  const page = read('shield.html').toString();
  assert.doesNotMatch(page, /https?:\/\//);
  for (const file of ['app.js', 'engine.js', 'bank.js', 'flight.js', 'shield.css'])
    assert(page.includes('assets/shield/' + file));
  const size = ['valley', 'turret', 'falcon', 'drones'].reduce((sum, key) => {
    const file = read('assets/shield/' + key + '.webp');
    assert.equal(file.subarray(8, 12).toString(), 'WEBP');
    return sum + file.length;
  }, 0);
  assert(size < 750000);
});
