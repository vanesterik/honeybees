const test = require('node:test');
const assert = require('node:assert/strict');
const { reviewVerdict, reworkOf, latestResult, signOffs, runResults, reworksSince, commitOf } = require('../scripts/pipeline.js');

const testPost = (icon) => `<!-- role:test -->\n## ${icon} Test\n\n**Spec:** v1  \n**Cases:** 5/5 passed  \n**Criteria tested:** 4/4  \n**Environment:** local  \n**Commit:** \`adcc769\``;
const reviewPost = (icon) => `<!-- role:review -->\n## ${icon} Review\n\n**Spec:** v1  \n**Criteria met:** 4/4  \n**Findings:** 0 blocking, 2 suggestions  \n**Tests run:** unit 62/62, integration 99/99  \n**Commit:** \`71a3e37\``;
const reworkPost = (role) => `<!-- role:build -->\n## Rework\n\n**Spec:** v1  \n**Findings of:** ${role}  \n**Fixed:** 2  \n**Not fixed:** 1  \n**Commit:** \`9f3c2a1\``;

test('reviewVerdict reads the verdict from the heading icon', () => {
  assert.equal(reviewVerdict(reviewPost('✅')), 'APPROVE');
  assert.equal(reviewVerdict(reviewPost('❌')), 'CHANGES REQUESTED');
  assert.equal(reviewVerdict(testPost('✅')), null);
});

test('reworkOf reads whose findings a rework answers, and its counts', () => {
  assert.deepEqual(reworkOf(reworkPost('review')), { role: 'review', fixed: 2, notFixed: 1 });
  assert.equal(reworkOf(testPost('✅')), null);
});

test('an old rework of test findings still reads as one, in the summaries', () => {
  assert.deepEqual(reworkOf(reworkPost('test')), { role: 'test', fixed: 2, notFixed: 1 });
  const [result] = runResults([{ body: reworkPost('test'), createdAt: '2026-11-05T09:00:00Z', url: 'w' }], '2026-11-05T08:00:00Z');
  assert.equal(result.line, '🔨 Rework of test findings: 2 fixed, 1 not fixed');
});

test('latestResult and signOffs read the new headings, and skip old test posts', () => {
  const entries = [
    { body: testPost('✅'), createdAt: '2026-11-05T10:00:00Z', url: 't' },
    { body: reviewPost('✅'), createdAt: '2026-11-05T10:10:00Z', url: 'r' },
  ];
  assert.deepEqual(latestResult(entries), { role: 'review', status: 'APPROVE', commit: '71a3e37', url: 'r' });
  assert.deepEqual(signOffs(entries), [{ role: 'review', commit: '71a3e37' }]);
});

test('the summaries keep their words, read from the new layout', () => {
  const results = runResults([
    { body: reworkPost('review'), createdAt: '2026-11-05T09:00:00Z', url: 'w' },
    { body: testPost('✅'), createdAt: '2026-11-05T10:00:00Z', url: 't' },
    { body: reviewPost('❌'), createdAt: '2026-11-05T10:10:00Z', url: 'r' },
  ], '2026-11-05T08:00:00Z');
  assert.deepEqual(results.map((r) => r.line), [
    '🔨 Rework of review findings: 2 fixed, 1 not fixed',
    '❌ Review CHANGES REQUESTED on `71a3e37`: 4/4 criteria met, 0 blocking, 2 suggestions',
  ]);
});

test('a rework in the new layout counts toward the rework limit', () => {
  assert.equal(reworksSince([{ body: reworkPost('review'), createdAt: '2026-11-05T10:00:00Z' }], '2026-11-05T09:00:00Z'), 1);
});

const buildPost = '<!-- role:build -->\n## 🔨 Build · 4 commits · unit 30/30 · `abc1234`\n\n<details>\n<summary>How to run it</summary>\n</details>';
const newRework = '<!-- role:build -->\n## Rework · 2 fixed · 1 not fixed · `9f3c2a1`\n\n| Finding | Fix | Commit |';

test('a build result and a rework read from their heading lines', () => {
  assert.deepEqual(reworkOf(newRework), { role: 'review', fixed: 2, notFixed: 1 });
  assert.equal(reworkOf(buildPost), null);
  assert.equal(commitOf(buildPost), 'abc1234');
  assert.equal(commitOf(newRework), '9f3c2a1');
  const results = runResults([
    { body: buildPost, createdAt: '2026-11-05T09:00:00Z', url: 'b' },
    { body: newRework, createdAt: '2026-11-05T10:00:00Z', url: 'w' },
  ], '2026-11-05T08:00:00Z');
  assert.deepEqual(results.map((r) => r.line), ['🔨 Rework of review findings: 2 fixed, 1 not fixed']);
  assert.deepEqual(runResults([{ body: buildPost, createdAt: '2026-11-05T09:00:00Z', url: 'b' }]).map((r) => r.line), ['🔨 Build: 4 commits, unit tests 30/30']);
  assert.deepEqual(signOffs([{ body: buildPost, createdAt: '2026-11-05T09:00:00Z' }, { body: newRework, createdAt: '2026-11-05T10:00:00Z' }]), [{ role: 'build', commit: 'abc1234' }, { role: 'build', commit: '9f3c2a1' }]);
  assert.equal(reworksSince([{ body: newRework, createdAt: '2026-11-05T10:00:00Z' }], '2026-11-05T09:00:00Z'), 1);
});

const newReview = (icon, blocking) => `<!-- role:review -->\n## ${icon} Review · 5/6 criteria · ${blocking} blocking · 1 suggestion · unit 30/30 · \`71a3e37\`\n\n### Criteria not met`;

test('a review reads its verdict, counts and commit from its heading line', () => {
  assert.equal(reviewVerdict(newReview('❌', 1)), 'CHANGES REQUESTED');
  assert.equal(reviewVerdict(newReview('✅', 0)), 'APPROVE');
  assert.equal(commitOf(newReview('✅', 0)), '71a3e37');
  assert.deepEqual(latestResult([{ body: newReview('✅', 0), createdAt: '2026-11-05T10:00:00Z', url: 'r' }]), { role: 'review', status: 'APPROVE', commit: '71a3e37', url: 'r' });
  assert.deepEqual(signOffs([{ body: newReview('✅', 0), createdAt: '2026-11-05T10:00:00Z' }]), [{ role: 'review', commit: '71a3e37' }]);
  assert.deepEqual(runResults([{ body: newReview('❌', 1), createdAt: '2026-11-05T10:00:00Z', url: 'r' }]).map((r) => r.line), [
    '❌ Review CHANGES REQUESTED on `71a3e37`: 5/6 criteria met, 1 blocking, 1 suggestion',
  ]);
});
