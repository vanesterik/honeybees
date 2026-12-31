const test = require('node:test');
const assert = require('node:assert/strict');
const { reworksSince, maxReworks, stoppedPlan, formatStopComment } = require('../scripts/pipeline.js');

const prBody = { source: 'pr-body', body: '<!-- role:plan -->\n**Spec:** v1 · **Builder:** sonnet · Closes #8', createdAt: '2026-11-05T10:01:00Z' };
const rework = (createdAt) => ({ source: 'pr-comment', body: '<!-- role:build -->\n## Rework · 1 fixed · 0 not fixed · `abc1234`', createdAt });
const build = { source: 'pr-comment', body: '<!-- role:build -->\n## 🔨 Build · 3 commits · unit 9/9 · `abc1234`', createdAt: '2026-11-05T10:20:00Z' };

test('reworksSince ignores reworks before the run', () => {
  const entries = [prBody, rework('2026-11-04T09:00:00Z'), build, rework('2026-11-05T10:30:00Z'), rework('2026-11-05T11:30:00Z')];
  assert.equal(reworksSince(entries, '2026-11-05T10:00:00Z'), 2);
});

test('reworksSince does not count the plan or the build result', () => {
  assert.equal(reworksSince([prBody, build], '2026-11-05T10:00:00Z'), 0);
});

test('maxReworks defaults to 2', () => {
  assert.equal(maxReworks({}), 2);
  assert.equal(maxReworks({ autopilot: { maxReworks: 0 } }), 0);
  assert.equal(maxReworks({ autopilot: { maxReworks: 3 } }), 3);
  assert.equal(maxReworks({ autopilot: { maxReworks: 'x' } }), 2);
  assert.equal(maxReworks({ autopilot: { maxReworks: -1 } }), 2);
});

test('stoppedPlan resumes a stopped story back in Build', () => {
  assert.deepEqual(stoppedPlan([{ number: 7, title: 'A', column: 'Build' }]), { resume: 7, clear: [], blocked: [] });
});

test('stoppedPlan clears a stopped story that is Done', () => {
  assert.deepEqual(stoppedPlan([{ number: 7, title: 'A', column: 'Done' }]), { resume: null, clear: [7], blocked: [] });
});

test('stoppedPlan blocks when any stopped story is outside Build and Done', () => {
  const plan = stoppedPlan([{ number: 7, title: 'A', column: 'Build' }, { number: 8, title: 'B', column: 'Test' }]);
  assert.deepEqual(plan, { resume: null, clear: [], blocked: [{ number: 8, title: 'B', column: 'Test' }] });
  for (const column of ['Plan', 'Spec', 'Review', 'Backlog', null]) {
    assert.deepEqual(stoppedPlan([{ number: 9, title: 'C', column }]).blocked, [{ number: 9, title: 'C', column }]);
  }
});

test('stoppedPlan with nothing stopped starts from the queue', () => {
  assert.deepEqual(stoppedPlan([]), { resume: null, clear: [], blocked: [] });
});

test('formatStopComment says why the run stopped and how to continue', () => {
  assert.equal(formatStopComment({ number: 8, reason: 'failed test after 2 reworks', url: 'https://x/c1' }), [
    '<!-- autopilot:stopped -->',
    '**Autopilot stopped at #8:** failed test after 2 reworks',
    'https://x/c1',
    'Move the story to Build to try again, or finish it with /honeybees:build 8 and /honeybees:review 8; the next /honeybees:autopilot continues from there.',
  ].join('\n\n'));
  assert.ok(!formatStopComment({ number: 8, reason: 'r' }).includes('undefined'));
});

const { stopColumn } = require('../scripts/pipeline.js');

test('stopColumn moves a story that stopped in Build to Plan, where its label blocks the next run until the developer looked', () => {
  assert.equal(stopColumn('Build'), 'Plan');
  assert.deepEqual(stoppedPlan([{ number: 8, title: 'B', column: stopColumn('Build') }]).blocked, [{ number: 8, title: 'B', column: 'Plan' }]);
});

test('stopColumn leaves a story that stopped elsewhere where it is', () => {
  for (const column of ['Test', 'Review', 'Spec', 'Plan', 'Done', null]) assert.equal(stopColumn(column), column);
});

test('formatStopComment says the story moved to Plan and how to continue from there', () => {
  assert.equal(formatStopComment({ number: 8, reason: 'failed test after 2 reworks', url: 'https://x/c1', movedTo: 'Plan' }), [
    '<!-- autopilot:stopped -->',
    '**Autopilot stopped at #8:** failed test after 2 reworks',
    'https://x/c1',
    'Moved to Plan. Revise the plan with /honeybees:plan 8, or move the story to Build to try it again as it is; the next /honeybees:autopilot continues from there.',
  ].join('\n\n'));
});

const fs = require('fs');
const path = require('path');
const { columnRead } = require('../scripts/pipeline.js');

test('columnRead reports any column on the board without an error', () => {
  for (const status of ['Backlog', 'Spec', 'Plan', 'Build', 'Review', 'Done', null]) {
    assert.deepEqual(columnRead(20, { onBoard: true, status }), { report: { number: 20, status }, error: null });
  }
});

test('columnRead fails only for an issue that is not on the board', () => {
  assert.deepEqual(columnRead(20, { onBoard: false, status: null }), { report: { number: 20, status: null }, error: '#20 is not on the board' });
});

test('autopilot reads the column with column, not with a check that exits 1 on every handover', () => {
  const text = fs.readFileSync(path.join(__dirname, '..', 'skills', 'autopilot', 'SKILL.md'), 'utf8');
  assert.match(text, /^\s*pipeline\.js column <n>$/m);
  assert.doesNotMatch(text, /pipeline\.js check <n>/);
  assert.doesNotMatch(text, /That is not an error here/);
});

test('formatStopComment says where a story that did not move stands', () => {
  const advice = (column) => formatStopComment({ number: 8, reason: 'r', column }).split('\n\n').pop();
  assert.equal(advice('Plan'), 'Still in Plan. Revise the plan with /honeybees:plan 8, or move the story to Build to try it again as it is; the next /honeybees:autopilot continues from there.');
  assert.equal(advice('Spec'), 'Still in Spec. Answer it with /honeybees:plan 8, after /honeybees:spec 8 if the spec has to change; the next /honeybees:autopilot continues from there.');
  assert.equal(advice('Review'), 'Still in Review. Review it again with /honeybees:review 8, or move it to Build to rework it; the next /honeybees:autopilot continues from there.');
});

test('the plan skill treats a story as stopped by its label, whatever state its PR is in, and takes the label off', () => {
  const skill = require('fs').readFileSync(require('path').join(__dirname, '..', 'skills', 'plan', 'SKILL.md'), 'utf8');
  assert.match(skill, /gh issue view <n> --json labels/);
  assert.match(skill, /^\| \*\*Spec\*\* or \*\*Plan\*\*, with the label `autopilot:stopped` \|/m);
  assert.match(skill, /gh issue edit <n> --remove-label autopilot:stopped/);
});

test('autopilot empties Plan before it takes a story from Spec, and hands that one to the planner', () => {
  const skill = fs.readFileSync(path.join(__dirname, '..', 'skills', 'autopilot', 'SKILL.md'), 'utf8');
  assert.deepEqual([...skill.matchAll(/^pipeline\.js queue (\w+)$/gm)].map((match) => match[1]), ['Plan', 'Spec']);
  assert.match(skill, /^\s*\| \*\*Spec\*\* \| Start the `honeybees:planner` agent/m);
  assert.match(skill, /^\s*\| planner \| Plan \| Start the builder\. \|$/m);
});

test('a story whose planner stopped in Spec stays there and blocks the next run until it is answered', () => {
  assert.equal(stopColumn('Spec'), 'Spec');
  assert.deepEqual(stoppedPlan([{ number: 8, title: 'B', column: 'Spec' }]).blocked, [{ number: 8, title: 'B', column: 'Spec' }]);
});

test('a revised spec waits for approval in Backlog, where autopilot does not take it', () => {
  const skill = fs.readFileSync(path.join(__dirname, '..', 'skills', 'spec', 'SKILL.md'), 'utf8');
  const post = skill.indexOf('gh issue edit <n> --body-file');
  const back = skill.indexOf('status <n> Backlog');
  assert.ok(back !== -1 && back < post);
  assert.ok(skill.indexOf('status <n> Spec') > post);
});
