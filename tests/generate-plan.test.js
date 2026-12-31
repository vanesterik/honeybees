const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');
const { planTasks, planSource, renderPlan } = require('../skills/plan/references/plan-tasks');

const generator = path.join(__dirname, '..', 'skills', 'plan', 'references', 'generate-plan.js');

const plan = `# Greet in Dutch Implementation Plan

**Goal:** Greet in Dutch.

**Builder:** haiku
**Skills:** python-patterns

## Task 1: Add the Dutch word (AC1)

**Files:**
- Modify: \`greet.js:12-20\`
- Test: \`test/greet.test.js\`

\`\`\`js
// ## Task 9: not a heading inside a code block
\`\`\`

### Step 1
Write the failing test.

## Task 2: Add the flag (AC2)

**Files:**
- Modify: \`greet.js\`
`;

const story = { number: 9, spec: '<!-- role:spec v2 -->\n## Context\n...', specVersion: 2, criteria: [{ id: 'AC1' }, { id: 'AC2' }] };

// A home and a project with the given user and project skills installed.
const skillRoots = ({ user = ['python-patterns'], project = [] } = {}) => {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'honeybees-home-'));
  const projectDir = fs.mkdtempSync(path.join(os.tmpdir(), 'honeybees-project-'));
  for (const [root, names] of [[home, user], [projectDir, project]]) {
    for (const name of names) {
      fs.mkdirSync(path.join(root, '.claude', 'skills', name), { recursive: true });
      fs.writeFileSync(path.join(root, '.claude', 'skills', name, 'SKILL.md'), `---\nname: ${name}\n---\n`);
    }
  }
  return { HOME: home, CLAUDE_PROJECT_DIR: projectDir };
};

// Runs the generator on plan.md, with story.json next to it.
const generate = ({ planText = plan, storyData = story, skills, args = [], cwd } = {}) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'honeybees-plan-'));
  fs.writeFileSync(path.join(dir, 'plan.md'), planText);
  if (storyData) fs.writeFileSync(path.join(dir, 'story.json'), JSON.stringify(storyData));
  const env = { ...process.env, ...skillRoots(skills) };
  return { dir, result: spawnSync('node', [generator, path.join(dir, 'plan.md'), ...args], { encoding: 'utf8', env, cwd }) };
};

const bodyFor = (options) => {
  const { dir, result } = generate(options);
  assert.equal(result.status, 0, result.stderr);
  return fs.readFileSync(path.join(dir, 'plan-body.md'), 'utf8');
};

const refusal = (options) => {
  const { result } = generate(options);
  assert.notEqual(result.status, 0, 'expected a refusal');
  return result.stderr;
};

test('the body is one header line, the task index, then the approach and each task folded', () => {
  assert.equal(bodyFor(), [
    '<!-- role:plan -->',
    '**Spec:** v2 · **Builder:** haiku · **Skills:** python-patterns · **Tasks:** 2 · Closes #9',
    '',
    '| Task | Criteria | Files |',
    '| --- | --- | --- |',
    '| Task 1: Add the Dutch word (AC1) | AC1 | `greet.js`, `test/greet.test.js` |',
    '| Task 2: Add the flag (AC2) | AC2 | `greet.js` |',
    '',
    '<details>',
    '<summary>Approach</summary>',
    '',
    '**Goal:** Greet in Dutch.',
    '',
    '</details>',
    '',
    '<details>',
    '<summary>Task 1: Add the Dutch word (AC1)</summary>',
    '',
    '**Files:**',
    '- Modify: `greet.js:12-20`',
    '- Test: `test/greet.test.js`',
    '',
    '```js',
    '// ## Task 9: not a heading inside a code block',
    '```',
    '',
    '### Step 1',
    'Write the failing test.',
    '',
    '</details>',
    '',
    '<details>',
    '<summary>Task 2: Add the flag (AC2)</summary>',
    '',
    '**Files:**',
    '- Modify: `greet.js`',
    '',
    '</details>',
    '',
  ].join('\n'));
});

test('planSource turns the body back into a source that renders the same body and reads the same tasks', () => {
  const body = bodyFor();
  const source = planSource(body);
  assert.match(source, /^\*\*Builder:\*\* haiku\n\*\*Skills:\*\* python-patterns\n/);
  assert.equal(renderPlan({ source, specVersion: 2, number: 9 }), body);
  assert.deepEqual(planTasks(source), planTasks(plan));
});

const autopilotPlan = `${plan.replace('**Skills:** python-patterns\n', '**Skills:** python-patterns\n**Planned by:** autopilot\n')}
## Decisions

- The flag is \`--dutch\`: it follows the existing \`--french\`.
`;

test('a plan by autopilot says so in its header, folds its decisions, and survives the round trip', () => {
  const body = bodyFor({ planText: autopilotPlan });
  assert.match(body, /\*\*Skills:\*\* python-patterns · \*\*Planned by:\*\* autopilot · \*\*Tasks:\*\* 2 · Closes #9/);
  assert.match(body, /<summary>Decisions<\/summary>\n\n- The flag is `--dutch`/);
  assert.equal(body.match(/Planned by/g).length, 1);
  assert.equal(renderPlan({ source: planSource(body), specVersion: 2, number: 9 }), body);
  assert.deepEqual(planTasks(planSource(body)), planTasks(plan));
});

test('it refuses a plan by autopilot that lists no decisions, and an unknown planner', () => {
  const missing = /needs a "## Decisions" section/;
  assert.match(refusal({ planText: autopilotPlan.replace(/## Decisions[\s\S]*$/, '') }), missing);
  assert.match(refusal({ planText: autopilotPlan.replace(/## Decisions[\s\S]*$/, '## Decisions\n') }), missing);
  assert.match(refusal({ planText: autopilotPlan.replace('by:** autopilot', 'by:** someone') }), /"\*\*Planned by:\*\* someone" is not a planner/);
});

test('a task without lines and a section after the last task survive the round trip', () => {
  const source = '**Builder:** sonnet\n**Skills:** none\n\n## Task 1: a\n\n## Task 2: b\n\nbody b\n\n### Step\n\nx\n\n## Self-review\n\nAll covered.\n';
  const body = renderPlan({ source, specVersion: 1, number: 3 });
  assert.match(body, /<summary>Task 1: a<\/summary>\n\n<\/details>/);
  assert.match(body, /<summary>Self-review<\/summary>\n\nAll covered\.\n\n<\/details>/);
  assert.equal(planSource(body), source);
  assert.deepEqual(planTasks(planSource(body)).map((task) => task.title), ['Task 1: a', 'Task 2: b']);
});

test('planTasks reads each task\'s criteria and files, and ignores headings in code blocks', () => {
  assert.deepEqual(planTasks(plan), [
    { title: 'Task 1: Add the Dutch word (AC1)', criteria: ['AC1'], files: ['greet.js', 'test/greet.test.js'] },
    { title: 'Task 2: Add the flag (AC2)', criteria: ['AC2'], files: ['greet.js'] },
  ]);
});

test('a project skill counts as installed, and Skills: none needs no skill', () => {
  assert.match(bodyFor({ planText: plan.replace('python-patterns', 'house-style'), skills: { user: [], project: ['house-style'] } }), /\*\*Skills:\*\* house-style ·/);
  assert.match(bodyFor({ planText: plan.replace('python-patterns', 'none'), skills: { user: [] } }), /\*\*Skills:\*\* none ·/);
});

test('it refuses a skill that is not installed, so a typo never reaches the builder', () => {
  assert.match(refusal({ planText: plan.replace('python-patterns', 'python-patterns, pyton-patterns') }), /pyton-patterns is not installed in ~\/\.claude\/skills or \.claude\/skills/);
});

test('it refuses a plan without the Builder or the Skills line, or with an unknown builder', () => {
  assert.match(refusal({ planText: plan.replace('**Builder:** haiku\n', '') }), /needs a "\*\*Builder:\*\* haiku" or "\*\*Builder:\*\* sonnet" line above the first task; found none/);
  assert.match(refusal({ planText: plan.replace('**Builder:** haiku', '**Builder:** opus') }), /found "opus"/);
  assert.match(refusal({ planText: plan.replace('**Skills:** python-patterns\n', '') }), /needs a "\*\*Skills:\*\*" line/);
});

test('haiku builds a small plan only: more tasks or files need sonnet', () => {
  const tasks = (n) => `**Builder:** haiku\n**Skills:** none\n\n${Array.from({ length: n }, (_, i) => `## Task ${i + 1}: Step ${i + 1}\n\n**Files:**\n- Modify: \`f${i}.js\`\n`).join('\n')}`;
  assert.equal(generate({ planText: tasks(4) }).result.status, 0);
  assert.match(refusal({ planText: tasks(5) }), /the plan has 5 tasks over 5 files; haiku builds at most 4 tasks over 6 files, so make the builder sonnet/);
  const manyFiles = `**Builder:** haiku\n**Skills:** none\n\n## Task 1: All\n\n**Files:**\n${Array.from({ length: 7 }, (_, i) => `- Create: \`f${i}.js\``).join('\n')}\n`;
  assert.match(refusal({ planText: manyFiles }), /1 tasks over 7 files/);
  assert.equal(generate({ planText: tasks(5).replace('haiku', 'sonnet') }).result.status, 0);
});

test('it refuses a plan without Task headings', () => {
  assert.match(refusal({ planText: '**Builder:** sonnet\n**Skills:** none\n\nJust prose.\n' }), /no "Task <n>" headings/);
});

test('it refuses a criterion the spec does not have', () => {
  assert.match(refusal({ planText: plan.replace('(AC2)', '(AC5)') }), /AC5 is mentioned, but the spec's criteria are AC1-AC2/);
});

test('it refuses an issue without a spec', () => {
  assert.match(refusal({ storyData: { number: 9, spec: null, specVersion: null, criteria: [] } }), /#9 has no spec/);
});

test('it refuses a plan.md that holds a rendered body instead of the source', () => {
  assert.match(refusal({ planText: `<!-- role:plan -->\n${plan}` }), /plan\.md holds a role marker/);
});

test('it refuses a body over GitHub\'s size limit instead of trimming it', () => {
  assert.match(refusal({ planText: plan.replace('Write the failing test.', 'x'.repeat(66000)) }), /over GitHub's limit of 65000/);
});

test('it prints the path, the spec version, the counts, the builder and the skills as JSON', () => {
  const { dir, result } = generate();
  assert.equal(result.status, 0, result.stderr);
  assert.deepEqual(JSON.parse(result.stdout), { body: path.join(dir, 'plan-body.md'), specVersion: 2, tasks: 2, files: 2, builder: 'haiku', skills: ['python-patterns'] });
});

// A repository on a feature branch with the given number of commits since main.
const repoWithCommits = (count) => {
  const repo = fs.mkdtempSync(path.join(os.tmpdir(), 'honeybees-plan-repo-'));
  const git = (...args) => spawnSync('git', args, { cwd: repo, encoding: 'utf8' });
  git('init', '-q', '-b', 'main');
  git('-c', 'user.name=t', '-c', 'user.email=t@t', 'commit', '-q', '--allow-empty', '-m', 'base');
  git('switch', '-q', '-c', 'feature/9-dutch');
  for (let i = 1; i <= count; i += 1) git('-c', 'user.name=t', '-c', 'user.email=t@t', 'commit', '-q', '--allow-empty', '-m', `task ${i}`);
  return repo;
};

test('at handover it accepts a plan whose tasks match the commits since main', () => {
  const { result } = generate({ args: ['--handover'], cwd: repoWithCommits(2) });
  assert.equal(result.status, 0, result.stderr);
  assert.equal(JSON.parse(result.stdout).commits, 2);
});

test('at handover it refuses a plan whose tasks no longer match the commits, such as with the Plan commit still there', () => {
  const { result } = generate({ args: ['--handover'], cwd: repoWithCommits(3) });
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /plan\.md has 2 tasks, but the branch has 3 commits since main/);
});

test('at handover it counts from origin/main, so a local main behind GitHub adds no other story\'s commits', () => {
  const repo = repoWithCommits(2);
  const git = (...args) => spawnSync('git', args, { cwd: repo, encoding: 'utf8' });
  // Another story merged on GitHub: origin/main moved on, the local main was never pulled, and the
  // branch was rebased onto origin/main.
  const remote = fs.mkdtempSync(path.join(os.tmpdir(), 'honeybees-plan-remote-'));
  spawnSync('git', ['init', '-q', '--bare', remote]);
  git('remote', 'add', 'origin', remote);
  git('switch', '-q', '-c', 'other', 'main');
  for (const subject of ['other 1', 'other 2']) git('-c', 'user.name=t', '-c', 'user.email=t@t', 'commit', '-q', '--allow-empty', '-m', subject);
  git('push', '-q', 'origin', 'other:main');
  git('fetch', '-q', 'origin');
  git('switch', '-q', 'feature/9-dutch');
  git('-c', 'user.name=t', '-c', 'user.email=t@t', 'rebase', '-q', 'origin/main');
  const { result } = generate({ args: ['--handover'], cwd: repo });
  assert.equal(result.status, 0, result.stderr);
  assert.equal(JSON.parse(result.stdout).commits, 2);
});

test('another story\'s criterion, written with its issue, is not checked against this spec', () => {
  const planText = plan.replace('Write the failing test.', 'Write the failing test. It replaces the tests of #15 AC7 and of #9 AC5 and AC6.');
  assert.match(bodyFor({ planText }), /the tests of #15 AC7 and of #9 AC5 and AC6\./);
});

test('a criterion of another story without its issue is refused, and the refusal says how to write it', () => {
  const stderr = refusal({ planText: plan.replace('Write the failing test.', 'Update the test "@AC7 returns null".') });
  assert.match(stderr, /AC7 is mentioned, but the spec's criteria are AC1-AC2; write another story's criterion with its issue, as in "#15 AC7"/);
  assert.match(stderr, /name an existing test tagged for another story by its file/);
});
