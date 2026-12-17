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

test('init moves a project from unity to honeybees, keeping its own settings and CLAUDE.md values', () => {
  const unitySection = [
    '<!-- unity:workflow:start -->',
    '## Team workflow (unity)',
    '',
    'Run `/unity:ship` to start `unity:builder`. E2E tests live in `e2e/`.',
    '<!-- unity:workflow:end -->',
  ].join('\n');
  const { run, read } = project({
    'CLAUDE.md': `# app\n\nUnity Engine notes stay as they are.\n\n${unitySection}\n`,
    '.claude/settings.json': JSON.stringify({
      permissions: { allow: ['Bash(npm test)'] },
      extraKnownMarketplaces: { unity: { source: { source: 'github', repo: 'vanesterik/unity' }, autoUpdate: true } },
      enabledPlugins: { 'unity@unity': true, 'other@market': true },
    }),
  });
  const { changes } = run();

  const settings = JSON.parse(read('.claude/settings.json'));
  assert.deepEqual(settings.enabledPlugins, { 'other@market': true, 'honeybees@honeybees': true });
  assert.deepEqual(Object.keys(settings.extraKnownMarketplaces), ['honeybees']);
  assert.deepEqual(settings.permissions, { allow: ['Bash(npm test)'] });

  const claudeMd = read('CLAUDE.md');
  assert.match(claudeMd, /Unity Engine notes stay as they are\./);
  assert.match(claudeMd, /<!-- honeybees:workflow:start -->\n## Team workflow \(honeybees\)/);
  assert.match(claudeMd, /Run `\/honeybees:ship` to start `honeybees:builder`\. E2E tests live in `e2e\/`\./);
  assert.doesNotMatch(claudeMd, /unity:|\(unity\)/);
  assert.equal((claudeMd.match(/honeybees:workflow:start/g) || []).length, 1);
  assert.ok(changes.some((change) => change.file === 'CLAUDE.md' && /renamed/.test(change.action)));
});

test('init leaves a marketplace named unity alone when it is someone else\'s', () => {
  const { run, read } = project({
    '.claude/settings.json': JSON.stringify({
      extraKnownMarketplaces: { unity: { source: { source: 'github', repo: 'someone/unity' } } },
      enabledPlugins: { 'unity@unity': true },
    }),
  });
  run();
  const settings = JSON.parse(read('.claude/settings.json'));
  assert.equal(settings.extraKnownMarketplaces.unity.source.repo, 'someone/unity');
  assert.equal(settings.enabledPlugins['unity@unity'], true);
});
