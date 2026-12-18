const test = require('node:test');
const assert = require('node:assert/strict');
const { builderChoice } = require('../scripts/pipeline.js');
const { renderPlan } = require('../skills/plan/references/plan-tasks');

const body = (builder, skills) => renderPlan({ source: `**Builder:** ${builder}\n**Skills:** ${skills}\n\n## Task 1: Greet\n`, specVersion: 1, number: 9 });

test('a new build runs on the model the plan names, and loads its skills first', () => {
  assert.deepEqual(builderChoice({ body: body('haiku', 'python-patterns, pytorch-patterns'), draft: true }), {
    model: 'haiku', skills: ['python-patterns', 'pytorch-patterns'], rework: false, prompt: 'Load first: python-patterns, pytorch-patterns',
  });
});

test('a plan without skills gives no prompt', () => {
  assert.deepEqual(builderChoice({ body: body('sonnet', 'none'), draft: true }), { model: 'sonnet', skills: [], rework: false, prompt: null });
});

test('rework, on a PR already marked ready, runs on sonnet whatever the plan names, with the same skills', () => {
  assert.deepEqual(builderChoice({ body: body('haiku', 'react-patterns'), draft: false }), { model: 'sonnet', skills: ['react-patterns'], rework: true, prompt: 'Load first: react-patterns' });
});

test('a PR body without a plan header, or with an unknown model, defaults to sonnet without skills', () => {
  assert.deepEqual(builderChoice({ body: '**Spec:** v1\n\nCloses #9', draft: true }), { model: 'sonnet', skills: [], rework: false, prompt: null });
  assert.equal(builderChoice({ body: body('opus', 'none'), draft: true }).model, 'sonnet');
  assert.equal(builderChoice({ body: null, draft: true }).model, 'sonnet');
});
