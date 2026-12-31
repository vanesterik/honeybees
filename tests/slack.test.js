const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const http = require('http');
const os = require('os');
const path = require('path');
const { spawn } = require('child_process');
const { VARIABLE, webhookUrl, stoppedMessage, finishedMessage, send } = require('../scripts/slack.js');

const script = path.join(__dirname, '..', 'scripts', 'pipeline.js');

const tempDir = (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'honeybees-slack-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  return dir;
};

// A webhook on this machine that keeps what it receives and answers with the given status and text.
const webhook = async (t, { status = 200, answer = 'ok' } = {}) => {
  const received = [];
  const server = http.createServer((request, response) => {
    let body = '';
    request.on('data', (chunk) => { body += chunk; });
    request.on('end', () => { received.push(JSON.parse(body)); response.writeHead(status).end(answer); });
  });
  await new Promise((resolve) => { server.listen(0, '127.0.0.1', resolve); });
  t.after(() => { server.closeAllConnections(); server.close(); });
  return { url: `http://127.0.0.1:${server.address().port}/services/SECRET`, received };
};

// A project on a board, with a gh that answers what stop and digest ask, and the given .env.
const project = (t, envFile) => {
  const dir = tempDir(t);
  fs.mkdirSync(path.join(dir, '.claude'));
  fs.writeFileSync(path.join(dir, '.claude', 'pipeline.json'), JSON.stringify({ project: { owner: 'o', number: 1, id: 'P', options: {} } }));
  if (envFile !== undefined) fs.writeFileSync(path.join(dir, '.env'), envFile);
  const bin = path.join(dir, 'bin');
  fs.mkdirSync(bin);
  fs.writeFileSync(path.join(bin, 'gh'), `#!/usr/bin/env node
const args = process.argv.slice(2);
const command = args.slice(0, 2).join(' ');
const answers = {
  'api graphql': { data: { repository: { issue: { projectItems: { nodes: [{ project: { id: 'P' }, fieldValueByName: { name: 'Spec' } }] } } } } },
  'issue view': { title: 'Greet <everyone>', url: 'https://github.com/o/r/issues/8', state: 'CLOSED' },
  'project item-list': { items: [] },
  'pr list': [{ number: 31, url: 'https://github.com/o/r/pull/31', body: 'Closes #8', mergedAt: '2026-11-05T12:00:00Z' }],
  'pr view': { commits: [{ messageHeadline: 'feat: greet' }] },
};
if (command === 'issue comment') console.log('https://github.com/o/r/issues/8#issuecomment-1');
else if (command === 'repo view') console.log('o/r');
else if (answers[command]) console.log(JSON.stringify(answers[command]));
`, { mode: 0o755 });
  return (...args) => new Promise((resolve) => {
    const env = { ...process.env, CLAUDE_PROJECT_DIR: dir, PATH: `${bin}${path.delimiter}${process.env.PATH}` };
    delete env[VARIABLE];
    const child = spawn('node', [script, ...args], { cwd: dir, env });
    const result = { stdout: '', stderr: '' };
    for (const name of ['stdout', 'stderr']) child[name].on('data', (chunk) => { result[name] += chunk; });
    child.on('close', (status) => resolve({ status, ...result }));
  });
};

const stop = ['stop', '8', '--reason', 'Should <!channel> be greeted & how?'];
const digest = ['digest', '--since', '2026-11-05T10:00:00Z', '--markdown'];

test('webhookUrl reads .env, prefers the environment, and is null when it is missing or empty', (t) => {
  const dir = tempDir(t);
  assert.equal(webhookUrl(dir, {}), null);
  fs.writeFileSync(path.join(dir, '.env'), `OTHER=1\n${VARIABLE}=\n`);
  assert.equal(webhookUrl(dir, {}), null);
  fs.writeFileSync(path.join(dir, '.env'), `OTHER=1\n${VARIABLE}="https://hooks.slack.com/services/a" # the team\n`);
  assert.equal(webhookUrl(dir, {}), 'https://hooks.slack.com/services/a');
  assert.equal(webhookUrl(dir, { [VARIABLE]: 'https://hooks.slack.com/services/b' }), 'https://hooks.slack.com/services/b');
});

test('stoppedMessage links the story and the result, and says what to do', () => {
  assert.equal(stoppedMessage({ number: 8, title: 'Greet', issueUrl: 'https://github.com/o/r/issues/8', reason: 'failed review after 2 reworks', url: 'https://x/c1', advice: 'Moved to Plan.' }), [
    '*Autopilot stopped* · o/r',
    '<https://github.com/o/r/issues/8|#8 Greet>',
    'failed review after 2 reworks',
    '<https://x/c1|The result that stopped it>',
    'Moved to Plan.',
  ].join('\n'));
});

test('finishedMessage lists what was merged, and says when nothing was', () => {
  const merged = [{ number: 7, title: 'A & B', url: 'https://github.com/o/r/issues/7', pr: { number: 31, url: 'https://github.com/o/r/pull/31' } }];
  assert.equal(finishedMessage({ merged }), [
    '*Autopilot finished: 1 merged* · o/r',
    '• <https://github.com/o/r/issues/7|#7 A &amp; B> · <https://github.com/o/r/pull/31|PR #31>',
  ].join('\n'));
  assert.equal(finishedMessage({ merged: [] }), '*Autopilot finished: nothing to merge*');
});

test('stop comments on the issue and sends the question, with no way to notify the whole channel', async (t) => {
  const { url, received } = await webhook(t);
  const result = await project(t, `${VARIABLE}=${url}\n`)(...stop);
  assert.equal(result.status, 0, result.stderr);
  assert.equal(result.stdout, 'https://github.com/o/r/issues/8#issuecomment-1\n');
  assert.equal(result.stderr, '');
  assert.equal(received.length, 1);
  assert.match(received[0].text, /^\*Autopilot stopped\* · o\/r\n<https:\/\/github\.com\/o\/r\/issues\/8\|#8 Greet &lt;everyone&gt;>\nShould &lt;!channel&gt; be greeted &amp; how\?\nStill in Spec\./);
});

test('without a webhook, stop says nothing about Slack', async (t) => {
  const result = await project(t)(...stop);
  assert.equal(result.status, 0, result.stderr);
  assert.equal(result.stderr, '');
});

test('a message Slack refuses, or that cannot be sent, is a warning without the URL, and stop still succeeds', async (t) => {
  const { url } = await webhook(t, { status: 404, answer: 'no_service' });
  const refused = await project(t, `${VARIABLE}=${url}\n`)(...stop);
  assert.equal(refused.status, 0);
  assert.equal(refused.stderr, 'Slack message not sent: Slack answered 404 no_service\n');
  for (const [bad, error] of [['http://127.0.0.1:1/SECRET', /not sent: \S/], ['SECRET', /is not a URL/]]) {
    const result = await project(t, `${VARIABLE}=${bad}\n`)(...stop);
    assert.equal(result.status, 0);
    assert.match(result.stderr, error);
    assert.doesNotMatch(result.stderr, /SECRET/);
  }
});

test('only a digest with --notify is sent, and only of a run that was not stopped', async (t) => {
  const { url, received } = await webhook(t);
  const run = project(t, `${VARIABLE}=${url}\n`);
  const plain = await run(...digest);
  await run(...digest, '--notify', '--stopped', '8');
  assert.equal(received.length, 0);
  const notified = await run(...digest, '--notify');
  assert.equal(notified.status, 0, notified.stderr);
  assert.equal(notified.stdout, plain.stdout);
  assert.deepEqual(received, [{ text: '*Autopilot finished: 1 merged* · o/r\n• <https://github.com/o/r/issues/8|#8 Greet &lt;everyone&gt;> · <https://github.com/o/r/pull/31|PR #31>' }]);
});

test('notify-test sends a message, and fails when there is no webhook or Slack refuses', async (t) => {
  const { url, received } = await webhook(t);
  assert.equal((await project(t, `${VARIABLE}=${url}\n`)('notify-test')).stdout, 'Slack message sent\n');
  assert.equal(received.length, 1);
  const none = await project(t)('notify-test');
  assert.equal(none.status, 1);
  assert.match(none.stderr, /No HONEYBEES_SLACK_WEBHOOK_URL in /);
  const { url: refusing } = await webhook(t, { status: 403, answer: 'invalid_token' });
  assert.equal((await project(t, `${VARIABLE}=${refusing}\n`)('notify-test')).status, 1);
});

test('send without a webhook does nothing', async () => {
  assert.deepEqual(await send(null, 'x'), { sent: false, error: null });
});
