import test from 'node:test';
import assert from 'node:assert/strict';
import { sleep } from './sleep.js';

test('sleep resolves after the requested delay', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  let resolved = false;
  const waiting = sleep(50).then(() => { resolved = true; });

  t.mock.timers.tick(49);
  await Promise.resolve();
  assert.equal(resolved, false);
  t.mock.timers.tick(1);
  await waiting;
  assert.equal(resolved, true);
});
