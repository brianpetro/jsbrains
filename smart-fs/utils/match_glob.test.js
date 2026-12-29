import test from 'node:test';
import assert from 'node:assert/strict';
import { match_glob } from './match_glob.js';

test('welcome** should match welcome.txt', () => {
    assert.equal(match_glob('welcome**', 'welcome.txt'), true);
});

test('**/.** should match hidden files and folders in subdirectories', () => {
    assert.equal(match_glob('**/.**', 'some/hidden/.file.txt'), true);
});

test('*.js should match file.js', () => {
    assert.equal(match_glob('*.js', 'file.js'), true);
});

test('*.js should not match file.txt', () => {
    assert.equal(match_glob('*.js', 'file.txt'), false);
});

test('file?.js should match file1.js', () => {
    assert.equal(match_glob('file?.js', 'file1.js'), true);
});

test('file?.js should match fileA.js', () => {
    assert.equal(match_glob('file?.js', 'fileA.js'), true);
});

test('file?.js should not match file10.js', () => {
    assert.equal(match_glob('file?.js', 'file10.js'), false);
});

test('file[abc].js should match filea.js', () => {
    assert.equal(match_glob('file[abc].js', 'filea.js'), true);
});

test('file[abc].js should match fileb.js', () => {
    assert.equal(match_glob('file[abc].js', 'fileb.js'), true);
});

test('file[abc].js should not match filed.js', () => {
    assert.equal(match_glob('file[abc].js', 'filed.js'), false);
});

test('file[!xyz].js should match filea.js', () => {
    assert.equal(match_glob('file[!xyz].js', 'filea.js'), true);
});

test('file[!xyz].js should not match filex.js', () => {
    assert.equal(match_glob('file[!xyz].js', 'filex.js'), false);
});

test('**/*.js should match path/to/file.js', () => {
    assert.equal(match_glob('**/*.js', 'path/to/file.js'), true);
});

test('**/test/*.js should match deeply/nested/test/file.js', () => {
    assert.equal(match_glob('**/test/*.js', 'deeply/nested/test/file.js'), true);
});

test('**/test/*.js should not match deeply/nested/file.js', () => {
    assert.equal(match_glob('**/test/*.js', 'deeply/nested/file.js'), false);
});

test('*.{js,ts} should match file.js', () => {
    assert.equal(match_glob('*.{js,ts}', 'file.js'), true);
});

test('*.{js,ts} should match file.ts', () => {
    assert.equal(match_glob('*.{js,ts}', 'file.ts'), true);
});

test('*.{js,ts} should not match file.py', () => {
    assert.equal(match_glob('*.{js,ts}', 'file.py'), false);
});

test('**/*.[jt]s should match path/to/file.js', () => {
    assert.equal(match_glob('**/*.[jt]s', 'path/to/file.js'), true);
});

test('**/*.[jt]s should match path/to/file.ts', () => {
    assert.equal(match_glob('**/*.[jt]s', 'path/to/file.ts'), true);
});

test('**/*.[jt]s should not match path/to/file.py', () => {
    assert.equal(match_glob('**/*.[jt]s', 'path/to/file.py'), false);
});

test('file.js should match file.js', () => {
    assert.equal(match_glob('file.js', 'file.js'), true);
});

test('file.js should not match file.js.map', () => {
    assert.equal(match_glob('file.js', 'file.js.map'), false);
});

test('*.JS should match file.JS', () => {
    assert.equal(match_glob('*.JS', 'file.JS'), true);
});

test('*.JS should not match file.js', () => {
    assert.equal(match_glob('*.JS', 'file.js'), false);
});

test('file\\.js should match file.js', () => {
    assert.equal(match_glob('file\\.js', 'file.js'), true);
});

test('file\\.js should not match filex.js', () => {
    assert.equal(match_glob('file\\.js', 'filex.js'), false);
});

test('**/*.[!d][!l][!l] should match path/to/file.jsx', () => {
    assert.equal(match_glob('**/*.[!d][!l][!l]', 'path/to/file.jsx'), true);
});

test('**/*.[!d][!l][!l] should not match path/to/file.dll', () => {
    assert.equal(match_glob('**/*.[!d][!l][!l]', 'path/to/file.dll'), false);
});

test('empty pattern should match empty string', () => {
    assert.equal(match_glob('', ''), true);
});

test('empty pattern should not match something', () => {
    assert.equal(match_glob('', 'something'), false);
});

test('* should not match empty string', () => {
    assert.equal(match_glob('*', ''), false);
});

test('* should match anything', () => {
    assert.equal(match_glob('*', 'anything'), true);
});

test('** should match anything/at/all', () => {
    assert.equal(match_glob('**', 'anything/at/all'), true);
});

test('a**b should match ac/b', () => {
    assert.equal(match_glob('a**b', 'ac/b'), true);
});

test('a**b should match aXb', () => {
    assert.equal(match_glob('a**b', 'aXb'), true);
});

test('a**b should match a/X/b', () => {
    assert.equal(match_glob('a**b', 'a/X/b'), true);
});

test('a*b should match aXb', () => {
    assert.equal(match_glob('a*b', 'aXb'), true);
});

test('a*b should not match a/X/b', () => {
    assert.equal(match_glob('a*b', 'a/X/b'), false);
});

test('a[X]b should match aXb', () => {
    assert.equal(match_glob('a[X]b', 'aXb'), true);
});

test('a[X]b should not match aYb', () => {
    assert.equal(match_glob('a[X]b', 'aYb'), false);
});

test('a[!X]b should not match aXb', () => {
    assert.equal(match_glob('a[!X]b', 'aXb'), false);
});

test('a[!X]b should match aYb', () => {
    assert.equal(match_glob('a[!X]b', 'aYb'), true);
});

test('a[\\]]b should match a]b', () => {
    assert.equal(match_glob('a[\\]]b', 'a]b'), true);
});

test('case-insensitive matching', () => {
    assert.equal(match_glob('*.js', 'FILE.JS', { case_sensitive: false }), true);
});

test('extended glob: +(...)', () => {
    assert.equal(match_glob('+(ab|cd).js', 'ab.js', { extended_glob: true }), true);
    assert.equal(match_glob('+(ab|cd).js', 'cd.js', { extended_glob: true }), true);
    assert.equal(match_glob('+(ab|cd).js', 'abcd.js', { extended_glob: true }), true);
    assert.equal(match_glob('+(ab|cd).js', 'ac.js', { extended_glob: true }), false);
});

test('extended glob: !(...)', () => {
    assert.equal(match_glob('!(*.js)', 'file.txt', { extended_glob: true }), true);
    assert.equal(match_glob('!(*.js)', 'file.js', { extended_glob: true }), false);
});

test('extended glob: @(...)', () => {
    assert.equal(match_glob('@(ab|cd).js', 'ab.js', { extended_glob: true }), true);
    assert.equal(match_glob('@(ab|cd).js', 'cd.js', { extended_glob: true }), true);
    assert.equal(match_glob('@(ab|cd).js', 'ac.js', { extended_glob: true }), false);
});

test('windows paths', () => {
    assert.equal(match_glob('path\\to\\*.js', 'path\\to\\file.js', { windows_paths: true }), true);
    assert.equal(match_glob('path/to/*.js', 'path\\to\\file.js', { windows_paths: true }), true);
});

test('complex pattern with all options', () => {
    const pattern = '**/@(src|lib)/**/!(*.test|*.spec).+(js|ts)';
    const options = { case_sensitive: false, extended_glob: true, windows_paths: true };
    
    assert.equal(match_glob(pattern, 'project/src/utils/helper.js', options), true);
    assert.equal(match_glob(pattern, 'PROJECT\\LIB\\COMPONENTS\\Button.TS', options), true);
    assert.equal(match_glob(pattern, 'project/src/tests/helper.test.js', options), false);
    assert.equal(match_glob(pattern, 'project/build/output.css', options), false);
});


/**
 * Test that special characters in glob patterns (like parentheses and percent signs)
 * do not cause an "Invalid regular expression" SyntaxError.
 */
test('should handle special characters like parentheses and percent signs in pattern', () => {
  // Simulate the problematic pattern similar to the screenshot:
  // e.g. "**/ARCHIVE/People Files/Joseph (\\% )/2018-06-25 Google Personal Information/**"
  const pattern = '**/ARCHIVE/People Files/Joseph (\\% )/2018-06-25*/**';

  // A path that includes parentheses, percent, and other chars
  const filePath = 'SomeRoot/ARCHIVE/People Files/Joseph (% )/2018-06-25 Google Personal Information Download/test.txt';

  // If match_glob or glob_to_regex produce an invalid RegExp, this will throw.
  try {
    // We only care that it does not blow up with a SyntaxError. Checking boolean:
    const matches = match_glob(pattern, filePath);
    assert.equal(matches, true, 'Match should succeed without throwing a SyntaxError');
  } catch (err) {
    assert.fail(`Unexpected error: ${err.message}`);
  }
});
