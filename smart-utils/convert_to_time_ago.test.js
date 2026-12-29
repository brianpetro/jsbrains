import test from 'node:test';
import assert from 'node:assert/strict';
import { convert_to_time_ago } from './convert_to_time_ago.js';

test('returns just now for current timestamp', () => {
  const out = convert_to_time_ago(Date.now());
  assert.equal(out, 'just now');
});

test('handles seconds input', () => {
  const ts = Math.floor(Date.now() / 1000) - 60;
  const out = convert_to_time_ago(ts);
  assert.equal(out, '1 minute ago');
});

test('describes future timestamps in milliseconds', () => {
  const now = Date.now();
  const original_now = Date.now;

  try {
    Date.now = () => now;
    const future = now + 90 * 1000;
    const out = convert_to_time_ago(future);

    assert.equal(out, 'in 1 minute');
  } finally {
    Date.now = original_now;
  }
});

test('describes future timestamps in seconds', () => {
  const now_in_seconds = Math.floor(Date.now() / 1000);
  const original_now = Date.now;

  try {
    Date.now = () => now_in_seconds * 1000;
    const future = now_in_seconds + 3600;
    const out = convert_to_time_ago(future);

    assert.equal(out, 'in 1 hour');
  } finally {
    Date.now = original_now;
  }
});
