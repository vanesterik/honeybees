const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');

const generator = path.join(__dirname, '..', 'skills', 'build', 'references', 'generate-build.js');

const git = (cwd, args) => {
  const result = spawnSync('git', ['-c', 'user.name=Test', '-c', 'user.email=test@example.com', ...args], { cwd, encoding: 'utf8' });
  assert.equal(result.status, 0, result.stderr);
  return result.stdout.trim();
};

const headSha = (repo) => git(repo, ['rev-parse', '--short', 'HEAD']);
// The branch's full commit SHAs, oldest first.
const branchShas = (repo) => git(repo, ['log', '--reverse', '--format=%H', 'main..HEAD']).split('\n');

// A repository with main and a feature branch holding the given commits, oldest first.
const repoWith = (subjects) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'honeybees-build-'));
  git(dir, ['init', '-q', '-b', 'main']);
  git(dir, ['commit', '-q', '--allow-empty', '-m', 'Initial commit']);
  git(dir, ['checkout', '-q', '-b', 'feature/9-greet-in-dutch']);
  for (const subject of subjects) git(dir, ['commit', '-q', '--allow-empty', '-m', subject]);
  return dir;
};

const story = {
  number: 9,
  title: 'Greet in Dutch',
  specVersion: 2,
  criteria: [{ id: 'AC1', text: 'Greets in Dutch' }, { id: 'AC2', text: 'Shows the flag' }, { id: 'AC3', text: 'Says `@koen` by name' }],
};

// Two tasks, one commit each: the first serves AC1, the second AC1 and AC2; another story's criterion
// and a task-level heading inside the second task don't end it or count. AC3 has no task.
const plan = [
  '# Greet in Dutch',
  '',
  '**Builder:** sonnet',
  '**Skills:** python-patterns, pytorch-patterns',
  '',
  '## Task 1: Add the Dutch greeting',
  'Serves AC1.',
  '',
  '## Task 2: Add the flag',
  '### Steps',
  'Serves AC2, keeps AC1 and #15 AC3 working.',
  '```js',
  '## Task 9: not a task, in a code block',
  '```',
  '',
].join('\n');

const baseData = {
  summary: 'Adds a `--dutch` flag to the greeting CLI.',
  criteria: [
    { id: 'AC1', unitTests: ['test/greet.test.js greets in Dutch', 'test/greet.test.js greets with a capital'] },
    { id: 'AC2', unitTests: ['test/greet.test.js reads the flag'] },
    { id: 'AC3', unitTests: [] },
  ],
  deviations: [{ ruling: 'Lowercase flag only', reason: 'The design names no other spelling', cost: 'a user typing --Dutch gets an error' }],
  run: ['node greet.js --dutch Koen'],
  unitTests: { passed: 12, total: 12 },
  skills: ['pytorch-patterns', 'python-patterns'],
};

// Runs the generator on a data file in a fresh artifacts directory, from inside the repository.
const generate = (data, { repo = repoWith(['Add the Dutch greeting', 'Add the flag']), storyData = story, planText = plan, name = 'build-data.json', flags = [] } = {}) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'honeybees-build-artifacts-'));
  const dataPath = path.join(dir, name);
  fs.writeFileSync(dataPath, JSON.stringify(data));
  if (storyData) fs.writeFileSync(path.join(dir, 'story.json'), JSON.stringify(storyData));
  if (planText) fs.writeFileSync(path.join(dir, 'plan.md'), planText);
  return { dir, repo, result: spawnSync('node', [generator, dataPath, ...flags], { cwd: repo, encoding: 'utf8' }) };
};

const commentFor = (data, options) => {
  const { dir, result } = generate(data, options);
  assert.equal(result.status, 0, result.stderr);
  return fs.readFileSync(path.join(dir, 'build.md'), 'utf8');
};

const refusal = (data, options) => {
  const { result } = generate(data, options);
  assert.notEqual(result.status, 0, 'expected a refusal');
  return result.stderr;
};

test('the build result is one heading line with the counts and the head commit, then only the exceptions', () => {
  const { repo, dir, result } = generate(baseData);
  assert.equal(result.status, 0, result.stderr);
  assert.equal(fs.readFileSync(path.join(dir, 'build.md'), 'utf8'), [
    '<!-- role:build -->',
    `## 🔨 Build · 2 commits · unit 12/12 · \`${headSha(repo)}\``,
    '',
    '**Left to the next /honeybees:test** (no unit test reaches them):',
    '- AC3: Says `@koen` by name',
    '',
    '**Deviations from the plan:**',
    '- **Lowercase flag only.** The design names no other spelling. If wrong: a user typing --Dutch gets an error.',
    '',
    '<details>',
    '<summary>How to run it</summary>',
    '',
    '```bash',
    'node greet.js --dutch Koen',
    '```',
    '',
    '</details>',
    '',
  ].join('\n'));
});

test('with every criterion unit-tested and no deviations, the result is the heading and the folded run commands', () => {
  const data = { ...baseData, criteria: baseData.criteria.map((c) => ({ ...c, unitTests: ['t'] })), deviations: [] };
  const comment = commentFor(data);
  assert.doesNotMatch(comment, /AC\d|Left to|Deviations/);
  assert.match(comment, /^<!-- role:build -->\n## 🔨 Build · 2 commits · unit 12\/12 · `[0-9a-f]{7}`\n\n<details>/);
});

test('the commit count comes from git, whatever the data says, and one commit reads as one', () => {
  assert.match(commentFor({ ...baseData, commits: 99 }, { repo: repoWith(['Only task']) }), /## 🔨 Build · 1 commit · unit/);
});

test('it refuses a build without plan.md next to the data, since the plan names the skills', () => {
  assert.match(refusal(baseData, { planText: null }), /no plan\.md next to it; save it with pipeline\.js plan <n>/);
});

test('the skills the builder loaded must be exactly the plan\'s, in any order', () => {
  assert.match(refusal({ ...baseData, skills: ['python-patterns'] }), /"skills" says you loaded python-patterns, but the plan names python-patterns, pytorch-patterns/);
  assert.match(refusal({ ...baseData, skills: ['python-patterns', 'pytorch-patterns', 'react-patterns'] }), /you loaded python-patterns, pytorch-patterns, react-patterns/);
  const { skills, ...withoutSkills } = baseData;
  assert.match(refusal(withoutSkills), /"skills" needs the pattern skills you loaded: the plan names python-patterns, pytorch-patterns/);
});

test('a plan with Skills: none takes an empty list, and the skills appear nowhere in the result', () => {
  const comment = commentFor({ ...baseData, skills: [] }, { planText: plan.replace('python-patterns, pytorch-patterns', 'none') });
  assert.doesNotMatch(comment, /patterns/);
  assert.match(refusal({ ...baseData, skills: ['python-patterns'] }, { planText: plan.replace('python-patterns, pytorch-patterns', 'none') }), /the plan names none/);
});

test('an @word in a deviation is wrapped in backticks, so GitHub mentions nobody', () => {
  const comment = commentFor({ ...baseData, deviations: [{ ruling: 'Greets @koen', reason: 'r', cost: 'c' }] });
  assert.match(comment, /\*\*Greets `@koen`\.\*\*/);
});

test('it refuses data that leaves out a criterion of the spec, or names one it does not have', () => {
  assert.match(refusal({ ...baseData, criteria: baseData.criteria.slice(0, 2) }), /must list every criterion of the spec, in order: the spec has AC1, AC2, AC3; the data has AC1, AC2/);
  assert.match(refusal({ ...baseData, criteria: [...baseData.criteria, { id: 'AC4', unitTests: [] }] }), /the data has AC1, AC2, AC3, AC4/);
});

test('it refuses a red unit test suite', () => {
  assert.match(refusal({ ...baseData, unitTests: { passed: 11, total: 12 } }), /11\/12 unit tests passed; a red suite is not handed over/);
});

test('it refuses data without run commands', () => {
  assert.match(refusal({ ...baseData, run: [] }), /"run" needs the commands/);
});

test('it refuses to run without the story next to the data', () => {
  assert.match(refusal(baseData, { storyData: null }), /no story\.json next to it/);
});

test('it refuses a branch without commits', () => {
  assert.match(refusal(baseData, { repo: repoWith([]) }), /no commits on this branch/);
});

test('it prints the path, the commit count, the untested criteria and the unit tests as JSON', () => {
  const { dir, result } = generate(baseData);
  assert.equal(result.status, 0, result.stderr);
  assert.deepEqual(JSON.parse(result.stdout), { comment: path.join(dir, 'build.md'), commits: 2, untested: ['AC3'], unitTests: { passed: 12, total: 12 } });
});

const reworkRepo = () => repoWith(['Add the Dutch greeting', 'Validate the name before greeting']);

const reworkFor = (repo, findings, rework = 'review', storyData = story) => {
  const { dir, result } = generate({ rework, findings }, { repo, name: 'rework-data.json', storyData });
  return { dir, result, comment: result.status === 0 ? fs.readFileSync(path.join(dir, 'rework.md'), 'utf8') : null };
};

test('a rework comment is one heading line with the counts and the head commit, then the findings', () => {
  const repo = reworkRepo();
  const { comment } = reworkFor(repo, [{ finding: 'Case 2: an empty name greets nobody', fix: 'Validate the name', commit: headSha(repo), proof: 'unit test "rejects an empty name"' }], 'review');
  assert.match(comment, new RegExp(`^<!-- role:build -->\\n## Rework · 1 fixed · 0 not fixed · \`${headSha(repo)}\`\\n\\n\\| Finding \\| Fix \\| Commit \\|\\n`));
});

test('a rework needs story.json', () => {
  const { result } = reworkFor(reworkRepo(), [{ finding: 'Case 2', disagree: 'no' }], 'review', null);
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /story\.json/);
});

test('a rework row holds the fix with its proof and its commit; a disagreement says why, without a commit', () => {
  const repo = reworkRepo();
  const sha = headSha(repo);
  const { comment } = reworkFor(repo, [
    { finding: 'Case 2: an empty name greets nobody', fix: 'Validate the name', commit: sha, proof: 'unit test "rejects an empty name"' },
    { finding: 'Case 5: the greeting is not bold', disagree: 'The design asks for plain text' },
  ]);
  assert.match(comment, new RegExp(`^\\| Case 2: an empty name greets nobody \\| Validate the name\\. Proof: unit test "rejects an empty name"\\. \\| \`${sha}\` \\|$`, 'm'));
  assert.match(comment, /^\| Case 5: the greeting is not bold \| Not fixed: The design asks for plain text\. \| — \|$/m);
  assert.match(comment, /^## Rework · 1 fixed · 1 not fixed · /m);
});

test('it refuses a fix whose commit is not on the branch', () => {
  const { result } = reworkFor(reworkRepo(), [{ finding: 'Case 2', fix: 'Validate', commit: 'deadbee', proof: 'unit test' }]);
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /deadbee is not a commit on this branch/);
});

test('it refuses a finding with neither a fix nor a disagreement', () => {
  const { result } = reworkFor(reworkRepo(), [{ finding: 'Case 2' }]);
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /findings 1 needs "fix", "commit" and "proof", or "disagree"/);
});

test('it refuses a rework that is not of review findings', () => {
  for (const role of ['design', 'test']) {
    const { result } = reworkFor(reworkRepo(), [{ finding: 'Case 2', disagree: 'no' }], role);
    assert.notEqual(result.status, 0);
    assert.match(result.stderr, /"rework" must be "review"/);
  }
});

test('a rework prints its counts and the path it wrote as JSON', () => {
  const repo = reworkRepo();
  const { dir, result } = reworkFor(repo, [{ finding: 'Case 2', fix: 'Validate', commit: headSha(repo), proof: 'unit test' }]);
  assert.equal(result.status, 0, result.stderr);
  assert.deepEqual(JSON.parse(result.stdout), { comment: path.join(dir, 'rework.md'), rework: 'review', fixed: 1, notFixed: 0 });
});
