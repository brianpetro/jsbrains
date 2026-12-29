import test from 'node:test';
import assert from 'node:assert/strict';
import { normalize_error } from './normalize_error.js';

test('normalize_error handles Error instances', () => {
  const error = new Error('Model exploded');
  const result = normalize_error(error);
  assert.deepEqual(result, {
    message: 'Model exploded',
    http_status: null,
    details: null,
  });
});

test('normalize_error reads nested error.message', () => {
  const error = { error: { message: 'Bad request', code: 400 } };
  const result = normalize_error(error);
  assert.deepEqual(result, {
    message: 'Bad request',
    http_status: null,
    details: {code: 400},
  });
});

test('normalize_error collapses string errors', () => {
  const result = normalize_error('Timeout connecting to model');
  assert.deepEqual(result, {
    message: 'Timeout connecting to model',
    details: null,
    http_status: null,
  });
});

test('normalize_error falls back to unknown message', () => {
  const result = normalize_error({});
  assert.deepEqual(result, {
    message: 'Unknown error',
    details: null,
    http_status: null,
  });
});

test('adds all other JSON compatible properties to details', () => {
  const error = { error: { message: 'Service unavailable', code: 503, info: 'Try again later' } };
  const result = normalize_error(error);
  assert.deepEqual(result, {
    message: 'Service unavailable',
    details: {code: 503, info: 'Try again later'},
    http_status: null,
  });
})

test('should handle if error object is an array (gemini stream)', () => {
  const error = [ {error: {message: 'First error', code: 400}}];
  const result = normalize_error(error, 400);
  assert.deepEqual(result, {
    message: 'First error',
    details: {code: 400},
    http_status: 400,
  });
});