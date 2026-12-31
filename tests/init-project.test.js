const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync } = require('child_process');

const script = path.join(__dirname, '..', 'scripts', 'init-project.js');

const project = (files) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'honeybees-init-'));
  for (const [relative, content] of Object.entries(files)) {
    fs.mkdirSync(path.dirname(path.join(dir, relative)), { recursive: true });
    fs.writeFileSync(path.join(dir, relative), content);
  }
  const run = () => JSON.parse(execFileSync('node', [script], { env: { ...process.env, CLAUDE_PROJECT_DIR: dir }, encoding: 'utf8' }));
  const read = (relative) => fs.readFileSync(path.join(dir, relative), 'utf8');
  return { run, read };
};

test('init enables honeybees in a new project', () => {
  const { run, read } = project({});
  run();
  const settings = JSON.parse(read('.claude/settings.json'));
  assert.equal(settings.enabledPlugins['honeybees@honeybees'], true);
  assert.equal(settings.extraKnownMarketplaces.honeybees.source.repo, 'vanesterik/honeybees');
  assert.match(read('CLAUDE.md'), /<!-- honeybees:workflow:start -->/);
});

test('init ignores artifacts/ and .env once, and leaves a pattern that covers .env alone', () => {
  const lines = (text) => text.split('\n').filter((line) => line && !line.startsWith('#'));
  const fresh = project({});
  fresh.run();
  assert.deepEqual(lines(fresh.read('.gitignore')), ['artifacts/', '.env']);
  assert.deepEqual(fresh.run().changes, []);
  const existing = project({ '.gitignore': 'node_modules/\n.env*\n' });
  existing.run();
  assert.deepEqual(lines(existing.read('.gitignore')), ['node_modules/', '.env*', 'artifacts/']);
});
