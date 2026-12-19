#!/usr/bin/env node
// Turns the builder's build-data.json into build.md, the build result it posts on the pull request at
// handover, and its rework-data.json into rework.md, the comment on reworked findings. The PR body is the
// plan and stays as it is.
// - the issue, the spec version and its criteria come from story.json (pipeline.js story), not from the data
// - every criterion of the spec is accounted for in the data, but only those without unit tests are shown
// - the skills the builder loaded are the plan's **Skills:** (plan.md next to the data), no more and no fewer
// - the commit count and the handed-over commit (the branch head) come from git (origin/main..HEAD, or main..HEAD without a remote), never from the data
// - a red unit test suite is refused: the builder doesn't hand one over
// - deviations are shown only when there are any; the run commands are folded
// - a rework fix names a commit that is on the branch; a finding left unfixed says why
// - both files avoid GitHub mentions: @words in prose are wrapped in backticks
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');
const { mainRef, planField, skillList } = require('../../plan/references/plan-tasks');

const usage = () => {
  console.error('Usage: node <plugin>/skills/build/references/generate-build.js artifacts/<n>-<slug>/<build-data|rework-data>.json');
  process.exit(1);
};

const fail = (message) => {
  console.error(`${path.basename(dataPath)} invalid: ${message}`);
  process.exit(1);
};

const dataPath = process.argv[2];
if (!dataPath) usage();

const absoluteDataPath = path.resolve(dataPath);
const dir = path.dirname(absoluteDataPath);
const data = JSON.parse(fs.readFileSync(absoluteDataPath, 'utf8'));

// Markdown table cells: no pipes or line breaks.
const flat = (value = '') => String(value).replace(/\|/g, '\\|').replace(/\s*\n\s*/g, ' ').trim();
// Wrap @words in backticks, so GitHub doesn't turn @AC1 into a user mention.
const mentions = (value = '') => String(value).replace(/(^|[^\w`])@([A-Za-z0-9][\w-]*)/g, '$1`@$2`');
const code = (value = '') => `\`${flat(value)}\``;
// One sentence: a trailing period added unless it already ends in punctuation.
const sentence = (value = '') => { const text = mentions(flat(value)); return /[.!?]$/.test(text) ? text : `${text}.`; };
// A fenced block whose content can't close the fence.
const fence = (lang, text) => ['```' + lang, String(text).replace(/```/g, "'''").replace(/\s+$/, ''), '```'];
const nonEmpty = (value) => typeof value === 'string' && value.trim() !== '';
const list = (value) => (Array.isArray(value) ? value : []);
const plural = (count, word) => `${count} ${word}${count === 1 ? '' : 's'}`;

// The branch's own commits, oldest first.
const branchCommits = () => {
  let log;
  const range = `${mainRef()}..HEAD`;
  try {
    log = execFileSync('git', ['log', '--reverse', '--format=%h %H %s', range], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
  } catch (error) {
    fail(`git log ${range} failed: ${String(error.stderr || error.message).trim()}`);
  }
  return log ? log.split('\n').map((line) => {
    const [sha, full, ...subject] = line.split(' ');
    return { sha, full, subject: subject.join(' ') };
  }) : [];
};

const readStory = () => {
  const storyPath = path.join(dir, 'story.json');
  if (!fs.existsSync(storyPath)) fail(`no story.json next to it; save it with pipeline.js story <n> > ${path.relative(process.cwd(), storyPath)}`);
  const story = JSON.parse(fs.readFileSync(storyPath, 'utf8'));
  if (!Number.isInteger(story.number) || !Number.isInteger(story.specVersion)) fail('story.json has no issue number or spec version; save it again with pipeline.js story <n>');
  return story;
};

// ---------- rework comment ----------

const writeRework = () => {
  if (data.rework !== 'review') fail('"rework" must be "review": only the review sends a story back to Build');
  const findings = list(data.findings);
  if (!findings.length) fail('"findings" needs a row for every blocking finding of the latest review');
  readStory();
  const commits = branchCommits();
  // Each fixed finding with the branch commit it names; a disagreement has none.
  const rows = findings.map((finding, index) => {
    if (!finding || !nonEmpty(finding.finding)) fail(`findings ${index + 1} needs a "finding"`);
    if (nonEmpty(finding.disagree)) return { finding, commit: null };
    if (!nonEmpty(finding.fix) || !nonEmpty(finding.commit) || !nonEmpty(finding.proof)) fail(`findings ${index + 1} needs "fix", "commit" and "proof", or "disagree" with the reason it is left unfixed`);
    const commit = commits.find((c) => c.full.startsWith(finding.commit.trim()));
    if (!commit) fail(`findings ${index + 1}: ${finding.commit} is not a commit on this branch`);
    return { finding, commit };
  });
  const fixed = rows.filter((row) => row.commit).length;
  const cell = (value) => mentions(flat(value));

  const md = [
    '<!-- role:build -->',
    `## Rework · ${fixed} fixed · ${findings.length - fixed} not fixed · ${code(commits[commits.length - 1].sha)}`,
    '',
    '| Finding | Fix | Commit |',
    '| --- | --- | --- |',
    ...rows.map(({ finding, commit }) => (commit
      ? `| ${cell(finding.finding)} | ${sentence(finding.fix)} Proof: ${sentence(finding.proof)} | ${code(commit.sha)} |`
      : `| ${cell(finding.finding)} | Not fixed: ${sentence(finding.disagree)} | — |`)),
  ];

  const commentPath = path.join(dir, 'rework.md');
  fs.writeFileSync(commentPath, md.join('\n') + '\n');
  console.log(JSON.stringify({ comment: commentPath, rework: data.rework, fixed, notFixed: findings.length - fixed }));
};

// ---------- the build result ----------

const writeBuild = () => {
  const story = readStory();
  const specIds = list(story.criteria).map((criterion) => criterion.id);
  const criteria = list(data.criteria);
  const dataIds = criteria.map((criterion) => criterion && criterion.id);
  if (!specIds.length) fail('the spec in story.json has no criteria');
  if (dataIds.join(',') !== specIds.join(',')) fail(`"criteria" must list every criterion of the spec, in order: the spec has ${specIds.join(', ')}; the data has ${dataIds.join(', ') || 'none'}`);
  const wording = Object.fromEntries(list(story.criteria).map((criterion) => [criterion.id, criterion.text]));

  const run = list(data.run).filter(nonEmpty);
  if (!run.length) fail('"run" needs the commands to start or use what was built');
  const deviations = list(data.deviations).map((entry, index) => {
    if (!entry || !nonEmpty(entry.ruling) || !nonEmpty(entry.reason) || !nonEmpty(entry.cost)) fail(`deviations ${index + 1} needs a "ruling", a "reason" and a "cost"`);
    return entry;
  });

  const unit = data.unitTests || {};
  if (!Number.isInteger(unit.passed) || !Number.isInteger(unit.total) || unit.total < 1 || unit.passed > unit.total) fail('"unitTests" needs whole numbers "passed" and "total", with passed <= total');
  if (unit.passed < unit.total) fail(`${unit.passed}/${unit.total} unit tests passed; a red suite is not handed over, so fix it or stop and report the failures`);

  // The pattern skills the plan names are loaded before the first task; the data says which were.
  const planPath = path.join(dir, 'plan.md');
  if (!fs.existsSync(planPath)) fail(`no plan.md next to it; save it with pipeline.js plan <n> > ${path.relative(process.cwd(), planPath)}`);
  const planned = skillList(planField(fs.readFileSync(planPath, 'utf8').replace(/\r\n/g, '\n'), 'Skills')).sort();
  if (!Array.isArray(data.skills)) fail(`"skills" needs the pattern skills you loaded: the plan names ${planned.join(', ') || 'none'}`);
  const loaded = [...new Set(data.skills.filter(nonEmpty).map((name) => name.trim()))].sort();
  if (loaded.join(',') !== planned.join(',')) fail(`"skills" says you loaded ${loaded.join(', ') || 'none'}, but the plan names ${planned.join(', ') || 'none'}; load every skill the plan names, and list exactly those`);

  const commits = branchCommits();
  if (!commits.length) fail('there are no commits on this branch yet');

  // Only the exceptions: the criteria no unit test reaches, which the next /honeybees:test covers.
  const untested = criteria.filter((criterion) => !list(criterion.unitTests).filter(nonEmpty).length);

  const md = [
    '<!-- role:build -->',
    `## 🔨 Build · ${plural(commits.length, 'commit')} · unit ${unit.passed}/${unit.total} · ${code(commits[commits.length - 1].sha)}`,
  ];
  if (untested.length) {
    md.push('', '**Left to the next /honeybees:test** (no unit test reaches them):');
    md.push(...untested.map((criterion) => `- ${criterion.id}: ${mentions(flat(wording[criterion.id]))}`));
  }
  if (deviations.length) {
    md.push('', '**Deviations from the plan:**');
    md.push(...deviations.map((entry) => `- **${sentence(entry.ruling)}** ${sentence(entry.reason)} If wrong: ${sentence(entry.cost)}`));
  }
  md.push('', '<details>', '<summary>How to run it</summary>', '', ...fence('bash', run.join('\n')), '', '</details>');

  const commentPath = path.join(dir, 'build.md');
  fs.writeFileSync(commentPath, md.join('\n') + '\n');
  console.log(JSON.stringify({ comment: commentPath, commits: commits.length, untested: untested.map((criterion) => criterion.id), unitTests: { passed: unit.passed, total: unit.total } }));
};

if (data.rework !== undefined) writeRework();
else writeBuild();
