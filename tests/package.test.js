const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');
const { execFileSync } = require('child_process');

const root = path.join(__dirname, '..');

// Claude Code runs an npm install for a plugin with a package.json and a lockfile, so a lockfile
// here would put the dev tools on every user's machine.
test('the plugin ships no npm lockfile', () => {
  const tracked = execFileSync('git', ['ls-files', 'package-lock.json', 'npm-shrinkwrap.json'], { cwd: root, encoding: 'utf8' });
  assert.equal(tracked, '');
});
