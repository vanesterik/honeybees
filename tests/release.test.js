const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync, spawnSync } = require('child_process');

const script = path.join(__dirname, '..', 'scripts', 'release.js');
const { notes, releaseCommit } = require(script);

const git = (cwd, ...args) => execFileSync('git', args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
const run = (cwd, ...args) => spawnSync(process.execPath, [script, ...args], { cwd, encoding: 'utf8' });

// A bare origin and a clone of it, whose plugin.json holds the version.
const project = (t, version) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'honeybees-release-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const origin = path.join(dir, 'origin.git');
  const clone = path.join(dir, 'clone');
  git(dir, 'init', '-q', '--bare', '-b', 'main', origin);
  git(dir, 'clone', '-q', origin, clone);
  for (const [key, value] of [['user.name', 'Test'], ['user.email', 'test@example.invalid'], ['commit.gpgsign', 'false'], ['tag.gpgsign', 'false']]) git(clone, 'config', key, value);
  git(clone, 'checkout', '-q', '-B', 'main');
  fs.mkdirSync(path.join(clone, '.claude-plugin'));
  fs.writeFileSync(path.join(clone, '.claude-plugin', 'plugin.json'), JSON.stringify({ name: 'honeybees', version }));
  git(clone, 'add', '-A');
  git(clone, 'commit', '-q', '-m', 'feat: start');
  return { origin, clone };
};
const commit = (clone, subject) => {
  git(clone, 'commit', '-q', '--allow-empty', '-m', subject);
  return git(clone, 'rev-parse', 'HEAD');
};
const push = (clone) => git(clone, 'push', '-q', 'origin', 'main');

test('the release commit is the newest one with exactly the release subject', () => {
  assert.deepEqual(releaseCommit([
    { sha: 'e', subject: 'fix: later work' },
    { sha: 'd', subject: 'chore(release): v1.2.3 again' },
    { sha: 'c', subject: 'chore(release): v1.2.2' },
    { sha: 'b', subject: 'chore(release): v1.2.1' },
  ]), { sha: 'c', version: '1.2.2' });
  assert.equal(releaseCommit([{ sha: 'a', subject: 'feat: start' }]), null);
});

test('release:tag tags the merged release commit when the local main is behind and later work follows it', (t) => {
  const { origin, clone } = project(t, '1.2.3');
  push(clone);
  const release = commit(clone, 'chore(release): v1.2.3');
  const head = commit(clone, 'fix: later work');
  push(clone);
  git(clone, 'reset', '-q', '--hard', 'HEAD~2');

  const result = run(clone, 'tag');

  assert.equal(result.status, 0, result.stderr);
  assert.equal(git(origin, 'rev-parse', 'v1.2.3^{commit}'), release);
  assert.equal(git(origin, 'cat-file', '-t', 'v1.2.3'), 'tag');
  assert.equal(git(origin, 'rev-parse', 'main'), head);
  assert.equal(git(origin, 'branch', '--format=%(refname:short)'), 'main');
});

test('release:tag refuses without a release commit on main', (t) => {
  const { origin, clone } = project(t, '1.2.3');
  push(clone);
  commit(clone, 'chore(release): v1.2.3'); // not merged

  const result = run(clone, 'tag');

  assert.equal(result.status, 1);
  assert.match(result.stderr, /no release commit/i);
  assert.equal(git(origin, 'tag'), '');
  assert.equal(git(clone, 'tag'), '');
});

test('release:tag refuses when plugin.json has another version than the release commit', (t) => {
  const { origin, clone } = project(t, '1.2.2');
  commit(clone, 'chore(release): v1.2.3');
  push(clone);

  const result = run(clone, 'tag');

  assert.equal(result.status, 1);
  assert.match(result.stderr, /1\.2\.3/);
  assert.match(result.stderr, /1\.2\.2/);
  assert.equal(git(origin, 'tag'), '');
  assert.equal(git(clone, 'tag'), '');
});

test('release:tag never moves a tag that is on origin', (t) => {
  const { origin, clone } = project(t, '1.2.3');
  const first = git(clone, 'rev-parse', 'HEAD');
  git(clone, 'tag', 'v1.2.3');
  commit(clone, 'chore(release): v1.2.3');
  push(clone);
  git(clone, 'push', '-q', 'origin', 'v1.2.3');

  const result = run(clone, 'tag');

  assert.equal(result.status, 1);
  assert.match(result.stderr, /already/);
  assert.equal(git(origin, 'rev-parse', 'v1.2.3^{commit}'), first);
});

test('release:tag says how to push a tag that exists only locally', (t) => {
  const { origin, clone } = project(t, '1.2.3');
  commit(clone, 'chore(release): v1.2.3');
  push(clone);
  git(clone, 'tag', 'v1.2.3');

  const result = run(clone, 'tag');

  assert.equal(result.status, 1);
  assert.match(result.stderr, /git push origin v1\.2\.3/);
  assert.equal(git(origin, 'tag'), '');
});

test("release:tag doesn't suggest pushing a local tag that is on another commit", (t) => {
  const { origin, clone } = project(t, '1.2.3');
  git(clone, 'tag', 'v1.2.3');
  commit(clone, 'chore(release): v1.2.3');
  push(clone);

  const result = run(clone, 'tag');

  assert.equal(result.status, 1);
  assert.doesNotMatch(result.stderr, /git push/);
  assert.match(result.stderr, /git tag -d v1\.2\.3/);
  assert.equal(git(origin, 'tag'), '');
});

const CHANGELOG = `# Changelog

All notable changes.

## [0.22.1](https://github.com/vanesterik/honeybees/compare/v0.22.0...v0.22.1) (2026-12-21)

### Features

* try a release

## [0.22.0] - 2026-12-19

### Removed

- A command.

## [0.21.0] - 2026-12-18

## [0.20.0] - 2026-12-17

- Older.
`;

test('the notes are one version\'s section, in the generated and the hand-written format', () => {
  assert.equal(notes(CHANGELOG, '0.22.1'), '### Features\n\n* try a release');
  assert.equal(notes(CHANGELOG, '0.22.0'), '### Removed\n\n- A command.');
});

test('a version without a section, or with an empty one, has no notes', () => {
  assert.equal(notes(CHANGELOG, '9.9.9'), null);
  assert.equal(notes(CHANGELOG, '0.21.0'), null);
  assert.equal(notes(CHANGELOG, '0.2.0'), null);
  assert.equal(notes(CHANGELOG, '0.22'), null);
});

test('release.js notes prints the section, and fails naming a version without one', (t) => {
  const { clone } = project(t, '0.22.0');
  fs.writeFileSync(path.join(clone, 'CHANGELOG.md'), CHANGELOG);

  const found = run(clone, 'notes', 'v0.22.0');
  assert.equal(found.status, 0, found.stderr);
  assert.equal(found.stdout, '### Removed\n\n- A command.\n');

  const missing = run(clone, 'notes', 'v9.9.9');
  assert.equal(missing.status, 1);
  assert.equal(missing.stdout, '');
  assert.match(missing.stderr, /9\.9\.9/);
});

test('release.js check compares the tag with plugin.json', (t) => {
  const { clone } = project(t, '1.2.3');
  assert.equal(run(clone, 'check', 'v1.2.3').status, 0);

  const other = run(clone, 'check', 'v1.2.4');
  assert.equal(other.status, 1);
  assert.match(other.stderr, /v1\.2\.4/);
  assert.match(other.stderr, /1\.2\.3/);
});
