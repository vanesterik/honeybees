// Reads and writes a story's plan. plan.md is the source the planner writes (and the builder keeps): a
// preamble with the **Builder:** and **Skills:** lines, then one "Task <n>" heading per task. The PR body
// is its rendered form: one header line, a task index, and each task folded in a <details> block.
// renderPlan turns the source into the body and planSource turns the body back into the source, so the
// builder works from the same plan.md the planner wrote.
// Shared by generate-plan.js (which checks and renders the plan), generate-build.js (which maps every
// criterion to the commits of the tasks that serve it, one commit per task) and pipeline.js plan.

// Lines with whether each one sits inside a fenced code block (the fence lines themselves count as inside).
const withFences = (text) => {
  let inside = false;
  return text.split('\n').map((line) => {
    const fence = /^\s*(```|~~~)/.test(line);
    const entry = { line, code: inside || fence };
    if (fence) inside = !inside;
    return entry;
  });
};

const heading = ({ line, code }) => (code ? null : line.match(/^(#{1,6})\s+(.*?)\s*$/));
const isTask = (match) => Boolean(match && /^Task\s+\d+\b/.test(match[2]));

// Another story's criterion, written with its issue ("#15 AC7", "#9 AC5 and AC6"), is not one of this
// spec's, so it is taken out before the plan's own criteria are read.
const ownMentions = (text) => text.replace(/#\d+(?:'s)?\s+@?AC\d+(?:(?:\s*,\s*|\s*,?\s+and\s+)@?AC\d+)*/g, '');

// The files a task names in its **Files:** list ("- Create: `src/a.js`", "- Modify: `src/b.js:12-30`"),
// without line ranges, in their order.
const taskFiles = (lines) => {
  const files = [];
  let inList = false;
  for (const line of lines) {
    if (/^\s*\*\*Files:?\*\*:?/.test(line)) { inList = true; continue; }
    if (!inList) continue;
    if (!line.trim()) { if (files.length) inList = false; continue; }
    if (!/^\s*[-*]\s/.test(line)) { inList = false; continue; }
    for (const [, file] of line.matchAll(/`([^`\s]+?)(?::\d+(?:-\d+)?)?`/g)) if (!files.includes(file)) files.push(file);
  }
  return files;
};

// The plan source split into its preamble lines and its tasks, each with its heading text and the
// lines below it. A task runs from its heading to the next heading at its own level or above.
const splitPlan = (text) => {
  const preamble = [];
  const tasks = [];
  let current = null;
  let after = false;
  for (const entry of withFences(text)) {
    const match = heading(entry);
    if (isTask(match)) {
      current = { title: match[2], level: match[1].length, entries: [] };
      tasks.push(current);
    } else if (match && current && match[1].length <= current.level) {
      current = null;
      after = true;
    } else if (current) {
      current.entries.push(entry);
    } else if (!after) {
      preamble.push(entry);
    }
  }
  return { preamble, tasks };
};

// The plan's tasks in order, each with the criteria of this spec it mentions (AC2, ...) and the files it names.
const planTasks = (text) => splitPlan(text).tasks.map(({ title, entries }) => {
  const lines = [title, ...entries.map((entry) => entry.line)];
  const ids = [...ownMentions(lines.join('\n')).matchAll(/\bAC(\d+)\b/g)].map((m) => `AC${Number(m[1])}`);
  return { title, criteria: [...new Set(ids)], files: taskFiles(lines) };
});

// A field line of the preamble, such as **Builder:** haiku.
const FIELD = (name) => new RegExp(`^\\s*\\*\\*${name}:\\*\\*\\s*(.*?)\\s*$`);
const planField = (text, name) => {
  const entry = splitPlan(text).preamble.find((e) => !e.code && FIELD(name).test(e.line));
  return entry ? entry.line.match(FIELD(name))[1] : null;
};

// The skills a **Skills:** value names: a comma-separated list, or "none".
const skillList = (value) => (!value || /^none$/i.test(value.trim()) ? [] : value.split(',').map((s) => s.trim()).filter(Boolean));

// Headings shifted by `by` levels, kept between ### and ######, outside code blocks.
const shift = (entries, by) => entries.map((entry) => {
  const match = heading(entry);
  return match ? `${'#'.repeat(Math.min(6, Math.max(3, match[1].length + by)))} ${match[2]}` : entry.line;
});

const trimBlank = (lines) => {
  const out = [...lines];
  while (out.length && !out[0].trim()) out.shift();
  while (out.length && !out[out.length - 1].trim()) out.pop();
  return out;
};

const cell = (value) => String(value).replace(/\|/g, '\\|').trim();
const folded = (summary, lines) => ['<details>', `<summary>${summary}</summary>`, '', ...lines, '', '</details>'];

// The PR body for a plan source: the marker, one header line, the task index, then the preamble (as
// "Approach") and each task folded. The preamble's # title and its Builder and Skills lines are left out:
// the PR has its own title, and the header line carries the fields.
const renderPlan = ({ source, specVersion, number }) => {
  const { preamble, tasks } = splitPlan(source);
  const builder = planField(source, 'Builder');
  const skills = skillList(planField(source, 'Skills'));
  const info = planTasks(source);
  const approach = trimBlank(shift(preamble.filter((e) => !(heading(e) && heading(e)[1].length === 1) && !(!e.code && (FIELD('Builder').test(e.line) || FIELD('Skills').test(e.line)))), 0));
  const md = [
    '<!-- role:plan -->',
    `**Spec:** v${specVersion} · **Builder:** ${builder} · **Skills:** ${skills.length ? skills.join(', ') : 'none'} · **Tasks:** ${tasks.length} · Closes #${number}`,
    '',
    '| Task | Criteria | Files |',
    '| --- | --- | --- |',
    ...info.map((task) => `| ${cell(task.title)} | ${task.criteria.join(', ') || '—'} | ${task.files.length ? task.files.map((f) => `\`${f}\``).join(', ') : '—'} |`),
  ];
  if (approach.length) md.push('', ...folded('Approach', approach));
  for (const task of tasks) md.push('', ...folded(task.title, trimBlank(shift(task.entries, 3 - (task.level + 1)))));
  return `${md.join('\n')}\n`;
};

// The plan source back from a PR body that renderPlan wrote: the Builder and Skills lines, the
// Approach as the preamble, and each folded task under a "## Task <n>" heading.
const planSource = (body) => {
  const text = String(body || '').replace(/\r\n/g, '\n');
  const header = text.split('\n').find((line) => /^\*\*Spec:\*\*/.test(line)) || '';
  const value = (name) => (header.match(new RegExp(`\\*\\*${name}:\\*\\*\\s*([^·]+?)\\s*(?:·|$)`)) || [])[1] || null;
  const out = [`**Builder:** ${value('Builder')}`, `**Skills:** ${value('Skills')}`];
  for (const [, summary, content] of text.matchAll(/<details>\n<summary>(.*?)<\/summary>\n\n([\s\S]*?)\n\n<\/details>/g)) {
    out.push('', ...(summary === 'Approach' ? [content] : [`## ${summary}`, '', content]));
  }
  return `${out.join('\n')}\n`;
};

module.exports = { withFences, heading, isTask, ownMentions, taskFiles, planTasks, planField, skillList, renderPlan, planSource };
