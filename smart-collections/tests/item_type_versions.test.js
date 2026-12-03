import test from 'ava';
import { Collection } from '../collection.js';

class Records extends Collection {}

function fixture(configured, fallback) {
  const env = {
    config: { items: { record: configured } },
    create_env_getter(target) { Object.defineProperty(target, 'env', { value: env }); },
  };
  return new Records(env, { item_type: fallback });
}

function item_type(version) {
  class Record {}
  if (version !== undefined) Record.version = version;
  return Record;
}

for (const newer_first of [true, false]) {
  test(`item type resolution compares SemVer parts with the newer candidate ${newer_first ? 'configured' : 'in collection options'}`, (t) => {
    const older = item_type('1.2.9');
    const newer = item_type('1.2.10');
    const candidates = newer_first ? [newer, older] : [older, newer];
    t.is(fixture(...candidates).item_type, newer);
  });

  test(`explicit record versions select the newer provider with ${newer_first ? 'configured' : 'option'} metadata winning`, (t) => {
    const older = { class: item_type('99.0.0'), version: '1.0.0' };
    const newer = { class: item_type('0.0.1'), version: '2.0.0' };
    const candidates = newer_first ? [newer, older] : [older, newer];
    t.is(fixture(...candidates).item_type, newer.class);
  });

  test(`legacy numeric item versions remain comparable with stable strings in ${newer_first ? 'configured' : 'option'} order`, (t) => {
    const older = item_type(2.1391);
    const newer = item_type('2.2.0');
    const candidates = newer_first ? [newer, older] : [older, newer];
    t.is(fixture(...candidates).item_type, newer);
  });
}

test('an unversioned record inherits its class version', (t) => {
  const newer = item_type('3.1.1');
  const older = item_type('3.1.0');
  t.is(fixture({ class: older }, { class: newer }).item_type, newer);
});

test('explicit zero and null record versions do not fall through to class versions', (t) => {
  for (const version of [0, null]) {
    const older = { class: item_type('99.0.0'), version };
    const newer = item_type('1.0.0');
    t.is(fixture(older, newer).item_type, newer);
    t.is(fixture(newer, older).item_type, newer);
  }
});

test('equal item versions retain configured provider priority', (t) => {
  const configured = item_type('1.2.3');
  const fallback = item_type('1.2.3');
  t.is(fixture(configured, { class: fallback }).item_type, configured);
});

test('unversioned candidates retain the established fallback behavior', (t) => {
  const configured = item_type();
  const fallback = item_type();
  t.is(fixture(configured, fallback).item_type, configured);
  t.is(fixture(undefined, { class: fallback }).item_type, fallback);
});

test('a stable string wins an equivalent legacy numeric version', (t) => {
  const numeric = item_type(2);
  const string = item_type('2.0.0');
  t.is(fixture(numeric, string).item_type, string);
  t.is(fixture(string, numeric).item_type, string);
});

test('missing item providers still fail with the collection diagnostic', (t) => {
  t.throws(() => fixture(undefined, undefined).item_type, { message: /No item_type found for collection 'records'/ });
});


for (const [older_version, newer_version] of [['2.2.5', 2.3], [0.001, 0.002]]) {
  for (const newer_first of [true, false]) {
    test(`item resolution preserves ${older_version} < ${newer_version} in ${newer_first ? 'new-first' : 'old-first'} order`, (t) => {
      const older = item_type(older_version), newer = item_type(newer_version);
      const candidates = newer_first ? [newer, older] : [older, newer];
      t.is(fixture(...candidates).item_type, newer);
    });
  }
}
