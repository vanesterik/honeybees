const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync } = require('child_process');

const root = path.join(__dirname, '..');
const read = (file) => fs.readFileSync(path.join(root, file), 'utf8');
const planSkill = read('skills/plan/SKILL.md');
const builder = read('agents/builder.md');

const message = (n) => planSkill.match(/^git commit --allow-empty -m "(.+)"$/m)[1].replace('<n>', n);
// The command in a document that finds the plan commit again, for story n and the whole history.
const lookup = (text, n) => text.match(/\$\((git log [^)\n]*--grep='[^'\n]+') origin\/main\.\.HEAD\)/)[1].replace('<n>', n);

test('the plan commit is a Conventional Commit, so a project with commitlint accepts it', () => {
  assert.match(message(42), /^chore: [a-z].*#42$/);
});

test('the builder and /honeybees:plan find the plan commit of their own story, also with its old message', (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'honeybees-plan-commit-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const git = (...args) => execFileSync('git', args, { cwd: dir, encoding: 'utf8' }).trim();
  const commit = (subject) => {
    git('-c', 'user.name=Test', '-c', 'user.email=test@example.invalid', '-c', 'commit.gpgsign=false', 'commit', '-q', '--allow-empty', '-m', subject);
    return git('rev-parse', 'HEAD');
  };
  git('init', '-q');
  const current = commit(message(42));
  const old = commit('Plan #43');
  commit(message(421));
  commit('feat: show the plan #42');

  for (const [name, text] of [['builder', builder], ['plan', planSkill]]) {
    const find = (n) => execFileSync('sh', ['-c', lookup(text, n)], { cwd: dir, encoding: 'utf8' }).trim();
    assert.equal(find(42), current, name);
    assert.equal(find(43), old, name);
  }
});
