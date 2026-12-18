const test = require('node:test');
const assert = require('node:assert/strict');
const { reviewVerdict, reworkOf, latestResult, allRunResults, reworksSince, commitOf } = require('../scripts/pipeline.js');

const buildPost = '<!-- role:build -->\n## 🔨 Build · 4 commits · unit 30/30 · `abc1234`\n\n<details>\n<summary>How to run it</summary>\n</details>';
const reworkPost = '<!-- role:build -->\n## Rework · 2 fixed · 1 not fixed · `9f3c2a1`\n\n| Finding | Fix | Commit |';
const reviewPost = (icon, blocking) => `<!-- role:review -->\n## ${icon} Review · 5/6 criteria · ${blocking} blocking · 1 suggestion · unit 30/30 · \`71a3e37\`\n\n### Criteria not met`;

test('a build result and a rework read from their heading lines', () => {
  assert.deepEqual(reworkOf(reworkPost), { fixed: 2, notFixed: 1 });
  assert.equal(reworkOf(buildPost), null);
  assert.equal(commitOf(buildPost), 'abc1234');
  assert.equal(commitOf(reworkPost), '9f3c2a1');
  const results = allRunResults([
    { body: buildPost, createdAt: '2026-11-05T09:00:00Z', url: 'b' },
    { body: reworkPost, createdAt: '2026-11-05T10:00:00Z', url: 'w' },
  ], '2026-11-05T08:00:00Z');
  assert.deepEqual(results.map((r) => r.line), ['🔨 Build: 4 commits, unit tests 30/30', '🔨 Rework: 2 fixed, 1 not fixed']);
});

test('a rework counts toward the rework limit', () => {
  assert.equal(reworksSince([{ body: reworkPost, createdAt: '2026-11-05T10:00:00Z' }], '2026-11-05T09:00:00Z'), 1);
  assert.equal(reworksSince([{ body: reworkPost, createdAt: '2026-11-05T08:00:00Z' }], '2026-11-05T09:00:00Z'), 0);
});

test('a review reads its verdict, counts and commit from its heading line', () => {
  assert.equal(reviewVerdict(reviewPost('❌', 1)), 'CHANGES REQUESTED');
  assert.equal(reviewVerdict(reviewPost('✅', 0)), 'APPROVE');
  assert.equal(reviewVerdict('<!-- role:review -->\n## ✅ Review'), null);
  assert.equal(commitOf(reviewPost('✅', 0)), '71a3e37');
  assert.deepEqual(allRunResults([{ body: reviewPost('❌', 1), createdAt: '2026-11-05T10:00:00Z', url: 'r' }]).map((r) => r.line), [
    '❌ Review CHANGES REQUESTED on `71a3e37`: 5/6 criteria met, 1 blocking, 1 suggestion',
  ]);
});

test('latestResult takes the newest review, or else the build', () => {
  assert.deepEqual(latestResult([
    { body: buildPost, createdAt: '2026-11-05T09:00:00Z', url: 'b' },
    { body: reviewPost('✅', 0), createdAt: '2026-11-05T10:00:00Z', url: 'r' },
  ]), { role: 'review', status: 'APPROVE', commit: '71a3e37', url: 'r' });
  assert.deepEqual(latestResult([{ body: buildPost, createdAt: '2026-11-05T09:00:00Z', url: 'b' }]), { role: 'build', status: null, commit: null, url: 'b' });
});
