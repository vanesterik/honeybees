const test = require('node:test');
const assert = require('node:assert/strict');
const { latestRoleComment, columnReport, commitOf, outsidePaths, closedWorkflowWarning, prForIssue, boardStatus, specVersion } = require('../scripts/pipeline.js');

test('latestRoleComment returns the newest comment carrying the role marker', () => {
  const entries = [
    { body: '<!-- role:test -->\nFAILURE', createdAt: '2026-11-01T10:00:00Z' },
    { body: 'Looks good to me', createdAt: '2026-11-01T12:00:00Z' },
    { body: '<!-- role:test -->\nPASS', createdAt: '2026-11-01T11:00:00Z' },
  ];
  assert.equal(latestRoleComment(entries, 'test').body, '<!-- role:test -->\nPASS');
});

test('latestRoleComment accepts a version after the role', () => {
  const entries = [{ body: '<!-- role:spec v2 -->\n## Design', createdAt: '2026-11-01T10:00:00Z' }];
  assert.equal(latestRoleComment(entries, 'spec').body, entries[0].body);
});

test('latestRoleComment does not match a role that only starts with the same name', () => {
  const entries = [{ body: '<!-- role:testing -->', createdAt: '2026-11-01T10:00:00Z' }];
  assert.equal(latestRoleComment(entries, 'test'), null);
});

test('latestRoleComment returns null when no comment has the marker', () => {
  assert.equal(latestRoleComment([{ body: 'hi', createdAt: '2026-11-01T10:00:00Z' }], 'review'), null);
});

test('columnReport reports a column that only differs in case or spacing as misnamed', () => {
  const report = columnReport(['Backlog', 'Build', 'Test'], ['Backlog', 'build', ' Test ']);
  assert.deepEqual(report.misnamed, [
    { expected: 'Build', found: 'build' },
    { expected: 'Test', found: ' Test ' },
  ]);
  assert.deepEqual(report.missing, []);
});

test('columnReport reports a column with no close match as missing', () => {
  const report = columnReport(['Backlog', 'Review'], ['Backlog', 'In Progress']);
  assert.deepEqual(report.missing, ['Review']);
  assert.deepEqual(report.misnamed, []);
});

test('commitOf reads the commit a role post names', () => {
  assert.equal(commitOf('<!-- role:review -->\n## ❌ Review · 5/6 criteria · 1 blocking · 0 suggestions · unit 9/9 · `abc1234`'), 'abc1234');
});

test('commitOf returns null for a post without a commit', () => {
  assert.equal(commitOf('Looks good'), null);
});

test('outsidePaths lists the files that are not under any of the prefixes', () => {
  const files = ['tests/integration/greet.js', 'tests/integration', 'greet.js', 'e2e-old/a.js'];
  assert.deepEqual(outsidePaths(files, ['tests/integration/', 'e2e/']), ['greet.js', 'e2e-old/a.js']);
});

test('closedWorkflowWarning warns when the board does not move closed issues', () => {
  const workflows = [{ name: 'Item closed', enabled: false }, { name: 'Pull request merged', enabled: false }];
  assert.match(closedWorkflowWarning(workflows), /Item closed/);
});

test('closedWorkflowWarning is quiet when the Item closed workflow is enabled', () => {
  const workflows = [{ name: 'Item closed', enabled: true }, { name: 'Pull request merged', enabled: false }];
  assert.equal(closedWorkflowWarning(workflows), null);
});

test('prForIssue picks the PR whose body closes the issue', () => {
  const prs = [
    { number: 11, body: 'Closes #90' },
    { number: 10, body: '<!-- role:build -->\nCloses #9\n\n## Summary' },
  ];
  assert.equal(prForIssue(prs, 9).number, 10);
});

test('prForIssue ignores a PR that only mentions the issue', () => {
  assert.equal(prForIssue([{ number: 10, body: 'Follow-up to #9' }], 9), null);
});

test('boardStatus reads the column on the configured board only', () => {
  const items = [
    { project: { id: 'PVT_other' }, fieldValueByName: { name: 'Done' } },
    { project: { id: 'PVT_ours' }, fieldValueByName: { name: 'Review' } },
  ];
  assert.deepEqual(boardStatus(items, 'PVT_ours'), { onBoard: true, status: 'Review' });
});

test('boardStatus tells an issue without a column from one not on the board', () => {
  assert.deepEqual(boardStatus([{ project: { id: 'PVT_ours' }, fieldValueByName: null }], 'PVT_ours'), { onBoard: true, status: null });
  assert.deepEqual(boardStatus([], 'PVT_ours'), { onBoard: false, status: null });
});

test('specVersion reads the version number from the spec marker', () => {
  assert.equal(specVersion('<!-- role:spec v3 -->\n## Context'), 3);
});

test('specVersion counts a marker without a version as version 1', () => {
  assert.equal(specVersion('<!-- role:spec -->\n## Context'), 1);
});

const { specOf } = require('../scripts/pipeline.js');

test('specOf reads the spec from the issue body when it carries the role:spec marker', () => {
  const issue = { body: '<!-- role:spec v3 -->\n## Context\nWhy.' };
  assert.deepEqual(specOf(issue), { body: issue.body, version: 3 });
});

test('specOf is null for an issue without the marker', () => {
  assert.equal(specOf({ body: 'Title only.' }), null);
  assert.equal(specOf({ body: null }), null);
});
