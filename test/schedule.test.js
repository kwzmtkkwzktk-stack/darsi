'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');
const path = require('node:path');

const state = { planner: { group: 0 } };
const schedule = vm.runInNewContext(
  fs.readFileSync(path.join(__dirname, '../assets/schedule.js'), 'utf8') +
    '\n;({baghdad,forDay,nextClass,shiftDay,clock})',
  { zone: 'Asia/Baghdad', state }
);

test('all 20 original timetable rows are usable and sorted', () => {
  const counts = [5, 4, 3, 4, 4, 0, 0];
  for (let day = 0; day < 7; day++) {
    const rows = schedule.forDay(day, 0);
    assert.equal(rows.length, counts[day]);
    assert.ok(rows.every((r, i) => r.subject && r.start > 0 && (i === 0 || rows[i - 1].start <= r.start)));
  }
  assert.equal(schedule.forDay(0)[0].teacher, 'د. هدى');
  assert.equal(schedule.forDay(4).at(-1).room, 7);
});
test('Baghdad calendar is independent of the device time zone', () => {
  const t = schedule.baghdad(new Date('2026-12-27T21:01:00.000Z'));
  assert.equal(t.day, 1);
  assert.equal(t.date, '2026-12-28');
  assert.equal(t.minutes, 1);
  assert.equal(schedule.shiftDay('2026-12-31', 1), '2027-01-01');
});
test('group rotation and analytical lab start stay consistent', () => {
  for (const [day, rotation] of [
    [1, [2, 0, 3]],
    [2, [3, 2, 0]],
    [4, [0, 3, 2]],
  ]) {
    rotation.forEach((subject, index) => {
      const lab = schedule.forDay(day, index + 1).find((r) => r.order);
      assert.equal(lab.n, subject);
      assert.equal(lab.start, subject === 2 ? 870 : 750);
      assert.ok(!lab.end || lab.end > lab.start);
    });
  }
});
test('next lecture skips past times and rolls over the weekend', () => {
  assert.equal(schedule.nextClass({ day: 0, minutes: 811 }).start, 870);
  for (const day of [4, 5, 6]) {
    const n = schedule.nextClass({ day, minutes: 1100 });
    assert.equal(n.day, 0);
    assert.equal(schedule.clock(n.start), '1:30');
  }
});
