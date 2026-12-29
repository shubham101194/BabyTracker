import test from 'node:test';
import assert from 'node:assert';
import { bottleState, finishBottle, dueMedicines, MIN } from './logic.js';

test('bottle expiry', () => {
  const f = { type: 'formula', ts: 0 };
  assert.equal(bottleState(f, 0).level, 'ok');
  assert.equal(bottleState(f, 90 * MIN).level, 'soon');
  assert.equal(bottleState(f, 120 * MIN).level, 'expired');
  assert.equal(bottleState({ type: 'pumped', ts: 0 }, 120 * MIN).level, 'ok');
});

test('finish without ml means discarded', () => {
  assert.equal(finishBottle({}, '', 1).ml, 0);
  assert.equal(finishBottle({}, '60', 1).ml, 60);
});

test('medicine reminder', () => {
  const at = (h) => new Date(2026, 0, 2, h).getTime();
  const plan = { id: 'p', type: 'plan', time: '09:00', ts: at(1) };
  assert.equal(dueMedicines([plan], at(8)).length, 0);
  assert.equal(dueMedicines([plan], at(10)).length, 1);
  assert.equal(dueMedicines([plan, { type: 'medicine', planId: 'p', ts: at(9) }], at(10)).length, 0);
});
