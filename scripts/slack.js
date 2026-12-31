// Messages to Slack about an autopilot run, through an incoming webhook, which is tied to one channel.
// Optional: without HONEYBEES_SLACK_WEBHOOK_URL in the project's .env (or the environment) nothing is sent.
// A message that can't be sent is a warning, never a failure of the run. The URL is a secret: whoever has
// it can post to the channel, so no message or warning here ever shows it.
const fs = require('fs');
const path = require('path');
const { parseEnv } = require('util');

const VARIABLE = 'HONEYBEES_SLACK_WEBHOOK_URL';
const TIMEOUT_MS = 5000;

// The webhook URL, from the environment or else the project's .env; null when neither has one filled in.
const webhookUrl = (root, env = process.env) => {
  const file = path.join(root, '.env');
  const value = env[VARIABLE] || (fs.existsSync(file) ? parseEnv(fs.readFileSync(file, 'utf8'))[VARIABLE] : '');
  return (value || '').trim() || null;
};

// Slack reads &, < and > as markup, such as <!channel>, which would notify everyone in the channel.
const escape = (text) => String(text).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const link = (url, text) => (url ? `<${url}|${escape(text)}>` : escape(text));

// The repository an issue URL belongs to, as owner/name.
const repoOf = (url) => (String(url || '').match(/^https?:\/\/[^/]+\/([^/]+\/[^/]+)\//) || [])[1] || null;
const heading = (text, url) => [`*${text}*`, repoOf(url)].filter(Boolean).join(' · ');

const stoppedMessage = ({ number, title, issueUrl, reason, url, advice }) => [
  heading('Autopilot stopped', issueUrl),
  link(issueUrl, `#${number} ${title}`),
  escape(reason),
  ...(url ? [link(url, 'The result that stopped it')] : []),
  escape(advice),
].join('\n');

const finishedMessage = ({ merged }) => [
  heading(`Autopilot finished: ${merged.length ? `${merged.length} merged` : 'nothing to merge'}`, merged.length ? merged[0].url : null),
  ...merged.map(({ number, title, url, pr }) => `• ${link(url, `#${number} ${title}`)}${pr ? ` · ${link(pr.url, `PR #${pr.number}`)}` : ''}`),
].join('\n');

// Posts the text. Resolves to { sent, error }: sent is false without an error when no webhook is set.
// An error names the cause without the URL, which fetch puts in some of its own messages.
const send = async (url, text) => {
  if (!url) return { sent: false, error: null };
  if (!URL.canParse(url)) return { sent: false, error: `${VARIABLE} is not a URL` };
  try {
    const response = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text }),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    const answer = (await response.text()).slice(0, 100);
    return response.ok ? { sent: true, error: null } : { sent: false, error: `Slack answered ${response.status} ${answer}`.trim() };
  } catch (error) {
    return { sent: false, error: (error.cause && error.cause.code) || error.name };
  }
};

module.exports = { VARIABLE, webhookUrl, stoppedMessage, finishedMessage, send };
