// The draft pull request's body is the plan, as /honeybees:plan renders it, read by pipeline.js before and
// during the build: the PR is found for its issue, the plan is found as the plan, and nothing reads a
// build result in it.
const test = require('node:test');
const assert = require('node:assert/strict');
const { prForIssue, closesIssue, latestResult, allRunResults, boardWarnings, latestRoleComment, commitOf } = require('../scripts/pipeline.js');
const { renderPlan } = require('../skills/plan/references/plan-tasks');

const source = '**Builder:** sonnet\n**Skills:** none\n\n## Task 1: Greet in Dutch (AC1)\n\n**Files:**\n- Modify: `greet.js`\n';
const body = renderPlan({ source, specVersion: 1, number: 9 });

const pr = { number: 10, url: 'https://github.com/o/r/pull/10', headRefName: 'feature/9-greet-in-dutch', body, createdAt: '2026-11-05T09:00:00Z' };
const entries = [{ source: 'pr-body', body, createdAt: pr.createdAt, url: pr.url }];

test('the draft PR is found for its issue, from the Closes in the plan\'s header line', () => {
  assert.equal(prForIssue([pr], 9), pr);
  assert.equal(closesIssue(body), 9);
});

test('the PR body is found as the plan, and names no commit', () => {
  assert.equal(latestRoleComment(entries, 'plan'), entries[0]);
  assert.equal(commitOf(body), null);
});

test('the plan is no build result: the board and the digest wait for the handover', () => {
  assert.equal(latestResult(entries), null);
  assert.deepEqual(allRunResults(entries, '2026-11-05T08:00:00Z'), []);
});

test('the draft PR raises no board warning for an issue on the board', () => {
  assert.deepEqual(boardWarnings({ issues: [{ number: 9 }], openPrs: [pr], mergedPrs: [], openIssues: [{ number: 9 }] }), []);
});
