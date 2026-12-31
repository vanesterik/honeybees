#!/usr/bin/env node
// Turns a story's plan (plan.md) into plan-body.md, the body of its draft pull request.
// - the spec version it implements and the issue it closes come from story.json (pipeline.js story)
// - every AC<n> the plan mentions is a criterion of that spec, unless it names another story's ("#15 AC7")
// - **Builder:** is haiku or sonnet; haiku only for a small plan (HAIKU_TASKS tasks, HAIKU_FILES files at most)
// - **Skills:** names pattern skills installed for the user (~/.claude/skills) or the project (.claude/skills), or none
// - **Planned by:** is autopilot or absent; a plan by autopilot lists what it settled itself under "## Decisions"
// - a body over GitHub's size limit is refused, never trimmed
// - with --handover, the tasks must match the branch's commits since main, one commit per task
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync } = require('child_process');
const { mainRef, ownMentions, planTasks, planField, hasDecisions, skillList, renderPlan } = require('./plan-tasks');

const LIMIT = 65000;
const BUILDERS = ['haiku', 'sonnet'];
// A plan Haiku builds: few tasks over few files. Above either, the builder is sonnet.
const HAIKU_TASKS = 4;
const HAIKU_FILES = 6;

const usage = () => {
  console.error('Usage: node <plugin>/skills/plan/references/generate-plan.js artifacts/<n>-<slug>/plan.md [--handover]');
  process.exit(1);
};

const fail = (message) => {
  console.error(`plan invalid: ${message}`);
  process.exit(1);
};

const planPath = process.argv[2];
const atHandover = process.argv.includes('--handover');
if (!planPath) usage();

const dir = path.dirname(path.resolve(planPath));
const storyPath = path.join(dir, 'story.json');
if (!fs.existsSync(storyPath)) fail('no story.json next to plan.md; save it with pipeline.js story <n> > artifacts/<n>-<slug>/story.json');
const story = JSON.parse(fs.readFileSync(storyPath, 'utf8'));
if (!story.spec) fail(`#${story.number} has no spec; the plan implements a spec`);
const planText = fs.readFileSync(path.resolve(planPath), 'utf8').replace(/\r\n/g, '\n');
if (/<!--\s*role:/.test(planText)) fail('plan.md holds a role marker, not the plan source; save it with pipeline.js plan <n>, or write the plan there again');

const count = (story.criteria || []).length;
const range = count === 1 ? 'AC1' : `AC1-AC${count}`;
for (const [, n] of ownMentions(planText).matchAll(/\bAC(\d+)\b/g)) {
  if (Number(n) < 1 || Number(n) > count) fail(`AC${n} is mentioned, but the spec's criteria are ${range}; write another story's criterion with its issue, as in "#15 AC${n}", and name an existing test tagged for another story by its file, not by its tag`);
}

const tasks = planTasks(planText);
if (!tasks.length) fail('plan.md has no "Task <n>" headings; give every task one, such as "## Task 1: <name>"');
const files = [...new Set(tasks.flatMap((task) => task.files))];

const builder = planField(planText, 'Builder');
if (!BUILDERS.includes(builder)) fail(`plan.md needs a "**Builder:** haiku" or "**Builder:** sonnet" line above the first task; found ${builder === null ? 'none' : `"${builder}"`}`);
if (builder === 'haiku' && (tasks.length > HAIKU_TASKS || files.length > HAIKU_FILES)) {
  fail(`the plan has ${tasks.length} tasks over ${files.length} files; haiku builds at most ${HAIKU_TASKS} tasks over ${HAIKU_FILES} files, so make the builder sonnet`);
}

const skillsValue = planField(planText, 'Skills');
if (skillsValue === null) fail('plan.md needs a "**Skills:**" line above the first task: the pattern skills the builder loads, or none');
const skills = skillList(skillsValue);
const projectRoot = process.env.CLAUDE_PROJECT_DIR || (() => {
  try { return execFileSync('git', ['rev-parse', '--show-toplevel'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim(); } catch { return process.cwd(); }
})();
const installed = (name) => [path.join(os.homedir(), '.claude', 'skills'), path.join(projectRoot, '.claude', 'skills')]
  .some((root) => fs.existsSync(path.join(root, name, 'SKILL.md')));
const missing = skills.filter((name) => !installed(name));
if (missing.length) fail(`${missing.join(', ')} ${missing.length === 1 ? 'is' : 'are'} not installed in ~/.claude/skills or .claude/skills; name pattern skills that are, or none`);

const plannedBy = planField(planText, 'Planned by');
if (plannedBy !== null && plannedBy !== 'autopilot') fail(`"**Planned by:** ${plannedBy}" is not a planner; write autopilot, or leave the line out of a plan the developer approves`);
if (plannedBy && !hasDecisions(planText)) fail('a plan by autopilot needs a "## Decisions" section after the last task: every decision the spec leaves open that you made, with why, or "None."');

const body = renderPlan({ source: planText, specVersion: story.specVersion || 1, number: story.number });
if (body.length > LIMIT) fail(`the body is ${body.length} characters, over GitHub's limit of ${LIMIT}; split the story with the developer`);

let commits;
if (atHandover) {
  const base = mainRef();
  commits = Number(execFileSync('git', ['rev-list', '--count', `${base}..HEAD`], { encoding: 'utf8' }).trim());
  if (commits !== tasks.length) fail(`plan.md has ${tasks.length} ${tasks.length === 1 ? 'task' : 'tasks'}, but the branch has ${commits} ${commits === 1 ? 'commit' : 'commits'} since ${base}; make plan.md the tasks you built, one per commit, and update the PR body with it`);
}

const bodyPath = path.join(dir, 'plan-body.md');
fs.writeFileSync(bodyPath, body);
console.log(JSON.stringify({ body: bodyPath, specVersion: story.specVersion || 1, tasks: tasks.length, files: files.length, builder, skills, ...(plannedBy ? { plannedBy } : {}), ...(atHandover ? { commits } : {}) }));
