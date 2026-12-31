// The steps of writing a plan, which /honeybees:plan and the planner agent share through pipeline.js plan-steps.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { planSteps } = require('../scripts/pipeline.js');

const root = path.join(__dirname, '..');

test('every script the steps name exists at the path they print', () => {
  const steps = planSteps();
  assert.doesNotMatch(steps, /<plugin>|CLAUDE_(SKILL_DIR|PLUGIN_ROOT)/);
  const scripts = [...steps.matchAll(/node "([^"]+\.js)"/g)].map((match) => match[1]);
  assert.ok(scripts.length >= 4, 'the steps run too few scripts');
  for (const script of scripts) assert.ok(fs.existsSync(script), script);
});

test('the plan skill follows the shared steps instead of repeating them', () => {
  const skill = fs.readFileSync(path.join(root, 'skills', 'plan', 'SKILL.md'), 'utf8');
  assert.match(skill, /pipeline\.js" plan-steps$/m);
  assert.doesNotMatch(skill, /generate-plan\.js/);
});
