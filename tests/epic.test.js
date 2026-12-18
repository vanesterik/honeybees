const test = require('node:test');
const assert = require('node:assert/strict');
const { epicStories, nextUnspecified, epicDone, epicWarnings, nextStep, formatBoard } = require('../scripts/pipeline.js');

test('epicStories reads one title per line, trimmed, without blank lines or list markers', () => {
  assert.deepEqual(epicStories('Guest checkout\n\n  - Saved cards \n2. Order history\r\n* Refunds\n'), ['Guest checkout', 'Saved cards', 'Order history', 'Refunds']);
});

test('epicStories refuses an empty list and a title given twice', () => {
  assert.throws(() => epicStories('\n  \n'), /lists no titles/);
  assert.throws(() => epicStories('Refunds\nGuest checkout\nRefunds'), /"Refunds" is listed twice/);
});

const spec = '<!-- role:spec v1 -->\n## Context\nWhy.';

test('nextUnspecified takes the first open story without a spec, in the epic\'s order', () => {
  const epics = [{ number: 1, stories: [
    { number: 2, title: 'A', state: 'closed', body: '' },
    { number: 3, title: 'B', state: 'open', body: spec },
    { number: 4, title: 'C', state: 'open', body: '' },
    { number: 5, title: 'D', state: 'open', body: null },
  ] }];
  assert.deepEqual(nextUnspecified(epics), { epic: 1, number: 4, title: 'C' });
});

test('nextUnspecified moves on to the next epic when one is fully specified, and is null when all are', () => {
  const done = { number: 1, stories: [{ number: 2, title: 'A', state: 'open', body: spec }] };
  const next = { number: 6, stories: [{ number: 7, title: 'E', state: 'open', body: '' }] };
  assert.deepEqual(nextUnspecified([done, next]), { epic: 6, number: 7, title: 'E' });
  assert.equal(nextUnspecified([done]), null);
  assert.equal(nextUnspecified([]), null);
});

const epic = (overrides) => ({ number: 1, state: 'OPEN', labels: [{ name: 'epic' }], total: 3, completed: 3, ...overrides });

test('epicDone is true for an open epic whose stories are all closed', () => {
  assert.equal(epicDone(epic()), true);
});

test('epicDone is false with a story left, without stories, when closed, without the label, or without an epic', () => {
  assert.equal(epicDone(epic({ completed: 2 })), false);
  assert.equal(epicDone(epic({ total: 0, completed: 0 })), false);
  assert.equal(epicDone(epic({ state: 'CLOSED' })), false);
  assert.equal(epicDone(epic({ labels: [{ name: 'bug' }] })), false);
  assert.equal(epicDone(null), false);
});

test('epicWarnings names an open epic whose stories are all closed', () => {
  const epics = [
    { number: 1, title: 'Checkout', url: 'https://x/1', total: 3, completed: 3 },
    { number: 9, title: 'Search', url: 'https://x/9', total: 4, completed: 1 },
    { number: 12, title: 'Empty', url: 'https://x/12', total: 0, completed: 0 },
  ];
  assert.deepEqual(epicWarnings(epics), [
    { type: 'epic-done', issue: 1, message: 'Epic #1 Checkout has all 3 stories closed, but is still open: https://x/1' },
  ]);
});

test('an epic has no next step, and the board marks it', () => {
  assert.equal(nextStep({ number: 1, column: 'Backlog', epic: true }), null);
  const overview = { columns: [{ name: 'Backlog', issues: [{ number: 1, title: 'Checkout', epic: true, next: null }, { number: 2, title: 'Guest checkout', next: '/honeybees:spec 2' }] }], warnings: [] };
  assert.match(formatBoard(overview), /^\*\*Backlog\*\* \(2\)\n- #1 Checkout \(epic\)\n- #2 Guest checkout → `\/honeybees:spec 2`/);
});
