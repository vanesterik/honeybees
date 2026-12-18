const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');

const generator = path.join(__dirname, '..', 'skills', 'review', 'references', 'generate-review.js');

const story = {
  number: 9,
  title: 'Greet in Dutch',
  specVersion: 1,
  criteria: [{ id: 'AC1', text: 'Greets in Dutch, as @koen asked' }, { id: 'AC2', text: 'Shows the flag' }],
};

// Runs the generator on a review-data.json in a fresh directory, with the story next to it.
const generate = (data, storyData = story) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'honeybees-review-'));
  const dataPath = path.join(dir, 'review-data.json');
  fs.writeFileSync(dataPath, JSON.stringify(data));
  if (storyData) fs.writeFileSync(path.join(dir, 'story.json'), JSON.stringify(storyData));
  return { dir, result: spawnSync('node', [generator, dataPath], { encoding: 'utf8' }) };
};

const reviewFor = (data) => {
  const { dir, result } = generate(data);
  assert.equal(result.status, 0, result.stderr);
  return fs.readFileSync(path.join(dir, 'review.md'), 'utf8');
};

const baseData = {
  issue: { number: 9, title: 'Greet in Dutch' },
  branch: 'feature/9-greet-in-dutch',
  commit: 'abc1234',
  criteria: [
    { id: 'AC1', where: ['greet.js:12', 'greet.js:20-22'], met: true },
    { id: 'AC2', where: ['greet.js:30'], met: true },
  ],
  blocking: [],
  suggestions: [{ title: 'Name the table', where: 'greet.js:3', body: 'A name like GREETINGS says what it holds.' }],
  tests: { unit: { passed: 11, total: 11 } },
};

test('an approval of a story that meets every criterion is one heading line, plus its suggestions folded', () => {
  assert.equal(reviewFor(baseData), [
    '<!-- role:review -->',
    '## ✅ Review · 2/2 criteria · 0 blocking · 1 suggestion · unit 11/11 · `abc1234`',
    '',
    '<details>',
    '<summary>1 suggestion</summary>',
    '',
    '1. **Name the table** · `greet.js:3`',
    '   A name like GREETINGS says what it holds.',
    '',
    '</details>',
    '',
  ].join('\n'));
});

test('without suggestions an approval is the heading alone: no criteria, strengths or declined behaviours', () => {
  const review = reviewFor({ ...baseData, suggestions: [] });
  assert.equal(review, '<!-- role:review -->\n## ✅ Review · 2/2 criteria · 0 blocking · 0 suggestions · unit 11/11 · `abc1234`\n');
  assert.doesNotMatch(review, /AC\d|Strengths|Declined|None\./);
});

test('a review without story.json next to it is refused', () => {
  const { result } = generate(baseData, null);
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /no story\.json/);
});

test('a blocking finding makes the verdict CHANGES REQUESTED, whatever the input says, and only the unmet criterion is shown', () => {
  const { dir, result } = generate({
    ...baseData,
    verdict: 'APPROVE',
    suggestions: [],
    criteria: [baseData.criteria[0], { id: 'AC2', where: ['greet.js:18'], met: false }],
    blocking: [{ title: 'Dutch ignored after --shout', where: 'greet.js:18', body: 'Run `--shout --lang nl Koen`: prints HELLO.' }],
  });
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stderr, /ignored; computed CHANGES REQUESTED/);
  assert.equal(fs.readFileSync(path.join(dir, 'review.md'), 'utf8'), [
    '<!-- role:review -->',
    '## ❌ Review · 1/2 criteria · 1 blocking · 0 suggestions · unit 11/11 · `abc1234`',
    '',
    '### Criteria not met',
    '',
    '| Criterion | Where |',
    '| --- | --- |',
    '| AC2: Shows the flag | `greet.js:18` |',
    '',
    '### Blocking',
    '',
    '1. **Dutch ignored after --shout** · `greet.js:18`',
    '   Run `--shout --lang nl Koen`: prints HELLO.',
    '',
  ].join('\n'));
});

test('an unmet criterion with no code to cite shows a dash, and @words in its wording are wrapped in backticks', () => {
  const review = reviewFor({ ...baseData, criteria: [{ id: 'AC1', where: [], met: false }, baseData.criteria[1]], blocking: [{ title: 'No Dutch', where: 'greet.js:1', body: 'It never greets in Dutch.' }] });
  assert.match(review, /^\| AC1: Greets in Dutch, as `@koen` asked \| — \|$/m);
});

test('a criterion not met without a blocking finding is refused', () => {
  const { result } = generate({ ...baseData, criteria: [baseData.criteria[0], { id: 'AC2', where: [], met: false }] });
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /AC2 is not met/);
});

test('a failed test run without a blocking finding is refused', () => {
  const { result } = generate({ ...baseData, tests: { unit: { passed: 10, total: 11 } } });
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /unit tests failed/);
});

test('an integration count is refused: the reviewer does not run integration or E2E tests', () => {
  const { result } = generate({ ...baseData, tests: { unit: { passed: 11, total: 11 }, integration: { passed: 9, total: 9 } } });
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /tests\.integration/);
});

test('criteria with a gap in their numbering are refused', () => {
  const { result } = generate({ ...baseData, criteria: [baseData.criteria[0], { ...baseData.criteria[1], id: 'AC3' }] });
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /expected AC2/);
});

test('a Where holding an explanation instead of a reference is refused', () => {
  const { result } = generate({ ...baseData, criteria: [{ id: 'AC1', where: ['greet.js:12 reads the flag'], met: true }, baseData.criteria[1]] });
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /file:line/);
});

test('a full commit SHA is shortened to 7 characters', () => {
  const review = reviewFor({ ...baseData, commit: '42b713a5f761395ecb6185adeb69b1858ffca1aa' });
  assert.match(review, /· `42b713a`$/m);
});

test('a review that leaves out the spec\'s last criterion is refused', () => {
  const { result } = generate(baseData, { ...story, criteria: [...story.criteria, { id: 'AC3', text: 'Waves' }] });
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /spec has 3 criteria and the review lists 2/);
});

test('a story without criteria is refused', () => {
  const { result } = generate(baseData, { ...story, criteria: [] });
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /no spec version or no criteria/);
});
