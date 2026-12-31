const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync } = require('child_process');

const root = path.join(__dirname, '..');
const read = (file) => fs.readFileSync(path.join(root, file), 'utf8');
const planSkill = read('skills/plan/SKILL.md');
const planSteps = read('skills/plan/references/writing-plan.md');
const builder = read('agents/builder.md');

const planCommit = (text) => text.match(/^git commit --allow-empty -m "(.+)"$/m)[1];
const message = (n) => planCommit(planSteps).replace('<n>', n);
// The builder's command that finds the plan commit again, for story n and the whole history.
const lookup = (text, n) => text.match(/\$\((git log [^)\n]*--grep='[^'\n]+') origin\/main\.\.HEAD\)/)[1].replace('<n>', n);

test('the plan commit is a Conventional Commit, so a project with commitlint accepts it', () => {
  assert.match(message(42), /^chore: [a-z].*#42$/);
});

test('a stopped story starts over from the same plan commit', () => {
  assert.equal(planCommit(planSkill), planCommit(planSteps));
});

const repository = (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'honeybees-plan-commit-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const git = (...args) => execFileSync('git', args, { cwd: dir, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
  git('init', '-q', '-b', 'main');
  for (const [key, value] of [['user.name', 'Test'], ['user.email', 'test@example.invalid'], ['commit.gpgsign', 'false']]) git('config', key, value);
  const commit = (subject) => {
    git('commit', '-q', '--allow-empty', '-m', subject);
    return git('rev-parse', 'HEAD');
  };
  return { dir, git, commit };
};

test('the builder finds the plan commit of its own story, also with its old message', (t) => {
  const { dir, commit } = repository(t);
  const current = commit(message(42));
  const old = commit('Plan #43');
  commit(message(421));
  commit('feat: show the plan #42');

  const find = (n) => execFileSync('sh', ['-c', lookup(builder, n)], { cwd: dir, encoding: 'utf8' }).trim();
  assert.equal(find(42), current);
  assert.equal(find(43), old);
});

// The git commands of the plan skill for a story autopilot stopped after its build. A line that fails
// stops the test, as it would stop the session that runs them.
const startOver = () => planSkill.match(/\*\*A stopped story\*\*[\s\S]*?```bash\n([\s\S]*?)```/)[1]
  .split('\n').filter((line) => !line.startsWith('gh ')).join('\n')
  .replaceAll('<n>', '42').replaceAll('<slug>', 'checkout');

for (const [state, subjects] of [
  ['whose plan commit the builder dropped', ['feat: first task', 'feat: second task']],
  ['that still has its plan commit', ['chore: plan #42', 'feat: first task']],
]) {
  test(`an approved revision of a stopped story ${state} starts over from a fresh plan commit`, (t) => {
    const { dir, git, commit } = repository(t);
    const origin = path.join(dir, 'origin.git');
    git('init', '-q', '--bare', origin);
    git('remote', 'add', 'origin', origin);
    const base = commit('feat: start');
    git('checkout', '-q', '-b', 'feature/42-checkout');
    subjects.forEach(commit);
    git('checkout', '-q', 'main');
    commit('feat: another story');
    git('push', '-q', '-u', 'origin', 'main', 'feature/42-checkout');

    execFileSync('sh', ['-e', '-c', startOver()], { cwd: dir, stdio: 'pipe' });

    assert.equal(git('log', '--format=%s', `${base}..origin/feature/42-checkout`), 'chore: plan #42');
    assert.equal(git('merge-base', 'origin/main', 'origin/feature/42-checkout'), base);
    assert.equal(git('branch', '--show-current'), 'main');
  });
}
