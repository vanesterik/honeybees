const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
const agent = (name) => fs.readFileSync(path.join(root, 'agents', `${name}.md`), 'utf8');
const frontmatter = (text) => (text.match(/^---\n([\s\S]*?)\n---\n/) || [])[1] || '';
const modelOf = (name) => (frontmatter(agent(name)).match(/^model:\s*(\S+)\s*$/m) || [])[1] || null;

test('the builder and the tester are pinned to sonnet', () => {
  assert.equal(modelOf('builder'), 'sonnet');
  assert.equal(modelOf('tester'), 'sonnet');
});

test('the planner inherits the session model, like the plans written with the developer', () => {
  assert.equal(modelOf('planner'), 'inherit');
});

test('the planner writes its plan with the shared steps, marks it as its own, and names every reason to stop', () => {
  const text = agent('planner');
  assert.match(text, /pipeline\.js" plan-steps$/m);
  assert.match(text, /`\*\*Planned by:\*\* autopilot`/);
  for (const reason of ['Visible behaviour', 'A new dependency or service', 'Loss of data', 'A contradiction']) assert.ok(text.includes(`**${reason}`), reason);
});

test('the reviewer judges the decisions of a plan the developer never read', () => {
  assert.match(agent('reviewer'), /`\*\*Planned by:\*\* autopilot` was never read by the developer/);
});

test('the reviewer inherits the session model, and says why', () => {
  assert.equal(modelOf('reviewer'), 'inherit');
  assert.match(agent('reviewer'), /`model: inherit` on purpose/);
});

test('the README names the model of every role', () => {
  const readme = fs.readFileSync(path.join(root, 'README.md'), 'utf8');
  for (const name of ['planner', 'builder', 'reviewer', 'tester']) {
    const row = readme.split('\n').find((line) => line.startsWith('|') && line.includes(`\`honeybees:${name}\``) && /sonnet|inherit/.test(line));
    assert.ok(row, `no model row for honeybees:${name}`);
    assert.ok(row.includes(modelOf(name)), `the README row for ${name} doesn't name ${modelOf(name)}`);
  }
});

test('the reviewer fetches the diff once', () => {
  const text = agent('reviewer');
  assert.equal((text.match(/^gh pr diff <pr>$/gm) || []).length, 1);
  assert.doesNotMatch(text, /The full diff, commit by commit/);
});

test('the builder loads two Superpowers skills at most, the debugging one only for a failure it does not understand, and plans nothing', () => {
  const text = agent('builder');
  const skills = [...new Set([...text.matchAll(/superpowers:([a-z-]+)/g)].map((match) => match[1]))].sort();
  assert.deepEqual(skills, ['systematic-debugging', 'test-driven-development']);
  assert.match(text, /Load `superpowers:systematic-debugging` only when something fails for a reason you don't understand/);
  assert.match(text, /Don't load Superpowers' `executing-plans`, `writing-plans` or `verification-before-completion`/);
});

test('the builder loads every pattern skill the plan names, whatever the Superpowers subagent note says, and stops when one does not load', () => {
  const text = agent('builder');
  assert.match(text, /\*\*Load every pattern skill the plan names\.\*\*/);
  assert.match(text, /whatever Superpowers' `SUBAGENT-STOP` note says/);
  assert.match(text, /A named skill that doesn't load is a stop/);
  assert.doesNotMatch(text, /if one is installed/);
  assert.match(text, /"skills": \["python-patterns"\]/);
});

test('the reviewer can load skills, and judges the code against its pattern skill', () => {
  const tools = (frontmatter(agent('reviewer')).match(/^tools:\s*(.+)$/m) || [])[1] || '';
  assert.ok(tools.split(/,\s*/).includes('Skill'), 'the reviewer has no Skill tool');
  assert.match(agent('reviewer'), /load every skill on the plan's `\*\*Skills:\*\*` line/);
});

test('every agent stays in the checkout it started in', () => {
  for (const name of ['planner', 'builder', 'reviewer', 'tester']) {
    assert.match(agent(name), /\*\*Work in the checkout you started in\.\*\*/, name);
    assert.match(agent(name), /never set `CLAUDE_PROJECT_DIR`/, name);
  }
});
