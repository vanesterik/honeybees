#!/usr/bin/env node
// Turns the spec draft (spec.md) into body.md, the issue body.
// - the version comes from story.json (pipeline.js story): the previous spec's plus one, or v1
// - spec.md has Context, Design and Acceptance criteria, then optionally Out of scope and Risks and open
//   questions, in that order, none empty: a section with nothing to say is left out
// - the criteria are "- AC<n>: text" lines numbered from 1 without gaps, and every AC<n> mentioned exists, unless it names another story's ("#15 AC7")
// - a comment over GitHub's size limit is refused, never trimmed
// - a spec with more criteria than CRITERIA_LIMIT is reported as large, never refused: the developer decides whether to split it
const fs = require('fs');
const path = require('path');

const REQUIRED = ['Context', 'Design', 'Acceptance criteria'];
const OPTIONAL = ['Out of scope', 'Risks and open questions'];
const LIMIT = 65000;
// The builder works a whole story in one context, so what a story costs grows faster than its number of
// tasks. Above this many acceptance criteria /honeybees:spec asks the developer whether to split the story.
const CRITERIA_LIMIT = 8;

const usage = () => {
  console.error('Usage: node <plugin>/skills/spec/references/generate-spec.js artifacts/<n>-<slug>/spec.md');
  process.exit(1);
};

const fail = (message) => {
  console.error(`spec invalid: ${message}`);
  process.exit(1);
};

const specPath = process.argv[2];
if (!specPath) usage();

const dir = path.dirname(path.resolve(specPath));
const read = (name, hint) => {
  const file = path.join(dir, name);
  if (!fs.existsSync(file)) fail(`no ${name} next to spec.md; ${hint}`);
  return fs.readFileSync(file, 'utf8').replace(/\r\n/g, '\n');
};

const specText = fs.readFileSync(path.resolve(specPath), 'utf8').replace(/\r\n/g, '\n');
const story = JSON.parse(read('story.json', 'save it with pipeline.js story <n> > artifacts/<n>-<slug>/story.json'));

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

// ---------- spec.md: the sections ----------

const sections = [];
for (const entry of withFences(specText)) {
  const match = heading(entry);
  if (match && match[1].length === 2) sections.push({ name: match[2], lines: [] });
  else if (sections.length) sections[sections.length - 1].lines.push(entry.line);
  else if (entry.line.trim() && !(match && match[1].length === 1)) fail(`"${entry.line.trim()}" comes before ## Context; only a # title may`);
}
const names = sections.map((section) => section.name);
// The required sections first, then any of the optional ones, in their order.
const optional = names.slice(REQUIRED.length);
const inOrder = names.slice(0, REQUIRED.length).join('|') === REQUIRED.join('|')
  && optional.every((name, index) => OPTIONAL.includes(name) && (index === 0 || OPTIONAL.indexOf(name) > OPTIONAL.indexOf(optional[index - 1])));
if (!inOrder) fail(`the sections must be ${REQUIRED.join(', ')}, then optionally ${OPTIONAL.join(' and ')}, in that order; found ${names.join(', ') || 'none'}`);
for (const section of sections) {
  section.body = section.lines.join('\n').trim();
  if (!section.body) fail(`"${section.name}" is empty`);
}
// pipeline.js reads the criteria under the first heading of any level called "Acceptance criteria".
for (const section of sections.slice(0, 2)) {
  const early = withFences(section.body).map(heading).find((match) => match && /^acceptance criteria\b/i.test(match[2]));
  if (early) fail(`"${early[0]}" in ${section.name}; the criteria parser would read it instead of the Acceptance criteria section, so rename it`);
}

const criteria = sections[2].body.split('\n').filter((line) => line.trim()).map((line, index) => {
  const match = line.match(/^- AC(\d+): (\S.*)$/);
  if (!match) fail(`"${line.trim()}" under Acceptance criteria; that section holds only "- AC<n>: text" lines`);
  if (Number(match[1]) !== index + 1) fail(`criterion ${index + 1} is numbered AC${match[1]}; number them AC1, AC2, ... without gaps`);
  return match[2];
});

// Another story's criterion, written with its issue ("#15 AC7", "#9 AC5 and AC6"), is not one of this
// spec's, so the check below leaves it out.
const ownMentions = (text) => text.replace(/#\d+(?:'s)?\s+@?AC\d+(?:(?:\s*,\s*|\s*,?\s+and\s+)@?AC\d+)*/g, '');

const range = criteria.length === 1 ? 'AC1' : `AC1-AC${criteria.length}`;
for (const [, n] of ownMentions(specText).matchAll(/\bAC(\d+)\b/g)) {
  if (Number(n) < 1 || Number(n) > criteria.length) fail(`AC${n} is mentioned, but the criteria are ${range}; write another story's criterion with its issue, as in "#15 AC${n}"`);
}

// ---------- body.md ----------

const version = story.spec ? (story.specVersion || 1) + 1 : 1;
const body = [
  `<!-- role:spec v${version} -->`,
  sections.map((section) => `## ${section.name}\n${section.body}`).join('\n\n'),
].join('\n') + '\n';
if (body.length > LIMIT) fail(`the body is ${body.length} characters, over GitHub's limit of ${LIMIT}; shorten the spec with the developer`);

const bodyPath = path.join(dir, 'body.md');
fs.writeFileSync(bodyPath, body);
console.log(JSON.stringify({ body: bodyPath, specVersion: version, criteria: criteria.length, criteriaLimit: CRITERIA_LIMIT, large: criteria.length > CRITERIA_LIMIT }));
