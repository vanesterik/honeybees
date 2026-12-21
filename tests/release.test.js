const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync, spawnSync } = require('child_process');

const script = path.join(__dirname, '..', 'scripts', 'release.js');
const { releaseCommit } = require(script);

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
