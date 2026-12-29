import test from 'node:test';
import assert from 'node:assert/strict';

import {
  get_display_fallback_level,
  get_event_level,
  get_event_severity,
  get_legacy_notification_level,
  get_next_notification_status,
  normalize_event_level,
} from '../event_level_utils.js';

test('normalize_event_level trims, lowercases, and rejects unknown values', () => {
  assert.equal(normalize_event_level(' Warning '), 'warning');
  assert.equal(normalize_event_level('MILESTONE'), 'milestone');
  assert.equal(normalize_event_level('unknown'), null);
  assert.equal(normalize_event_level(null), null);
});

test('get_legacy_notification_level reads only the legacy notification namespace', () => {
  assert.equal(get_legacy_notification_level('notification:error'), 'error');
  assert.equal(get_legacy_notification_level('sync:error'), null);
});

test('get_display_fallback_level is error-only and display-only', () => {
  assert.equal(get_display_fallback_level('sync:error'), 'error');
  assert.equal(get_display_fallback_level('sync:warning'), null);
  assert.equal(get_display_fallback_level('sync:error:extra'), null);
});

test('get_event_level is payload-first, then legacy, then optional display fallback', () => {
  assert.equal(get_event_level('notification:warning', { level: ' error ' }), 'error');
  assert.equal(get_event_level('notification:info', {}), 'info');
  assert.equal(get_event_level('sync:error', {}), null);
  assert.equal(get_event_level('sync:error', {}, { allow_display_fallback: true }), 'error');
});

test('get_event_severity maps milestone to attention and ignores info', () => {
  assert.equal(get_event_severity('milestone'), 'attention');
  assert.equal(get_event_severity('attention'), 'attention');
  assert.equal(get_event_severity('warning'), 'warning');
  assert.equal(get_event_severity('error'), 'error');
  assert.equal(get_event_severity('info'), null);
});

test('get_next_notification_status escalates only and never downgrades', () => {
  assert.equal(get_next_notification_status(null, 'domain:event', { level: 'attention' }), 'attention');
  assert.equal(get_next_notification_status('warning', 'domain:event', { level: 'milestone' }), 'warning');
  assert.equal(get_next_notification_status('error', 'domain:event', { level: 'warning' }), 'error');
});
