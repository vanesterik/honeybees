#!/usr/bin/env node
// The parts of a release that commit-and-tag-version leaves out (see Releasing in CLAUDE.md).
//
//   node scripts/release.js tag    tags the merged release commit on origin/main and pushes the tag
const { execFileSync } = require('child_process');

const RELEASE_SUBJECT = /^chore\(release\): v(\d+\.\d+\.\d+)$/;
const PLUGIN = '.claude-plugin/plugin.json';

const git = (...args) => execFileSync('git', args, { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, stdio: ['ignore', 'pipe', 'pipe'] }).trim();
const fail = (message) => { console.error(message); process.exit(1); };

// The newest release commit in a log that starts with the newest commit.
const releaseCommit = (log) => {
  for (const { sha, subject } of log) {
    const match = subject.match(RELEASE_SUBJECT);
    if (match) return { sha, version: match[1] };
  }
  return null;
};

// Tags the commit on origin/main, not a branch's: a rebase merge gives it a new SHA.
const tag = () => {
  git('fetch', '--quiet', 'origin', 'main');
  const log = git('log', '--format=%H%x09%s', 'origin/main').split('\n').map((line) => {
    const [sha, ...subject] = line.split('\t');
    return { sha, subject: subject.join('\t') };
  });
  const release = releaseCommit(log);
  if (!release) fail('There is no release commit on origin/main. Merge the pull request from `npm run release` first.');

  const { sha, version } = release;
  const name = `v${version}`;
  const pluginVersion = JSON.parse(git('show', `${sha}:${PLUGIN}`)).version;
  if (pluginVersion !== version) fail(`The release commit ${sha.slice(0, 7)} says ${version}, but ${PLUGIN} there says ${pluginVersion}.`);

  if (git('ls-remote', '--tags', 'origin', `refs/tags/${name}`)) fail(`${name} is already released: the tag is on origin.`);
  if (git('tag', '--list', name)) {
    fail(git('rev-parse', `${name}^{commit}`) === sha
      ? `${name} exists here, but not on origin. Push it: git push origin ${name}`
      : `${name} exists here on another commit than the release commit ${sha.slice(0, 7)}. Delete it (git tag -d ${name}) and run this again.`);
  }

  git('tag', '-a', name, sha, '-m', `chore(release): ${name}`);
  git('push', '--quiet', 'origin', `refs/tags/${name}`);
  console.log(`Tagged ${sha.slice(0, 7)} as ${name} and pushed the tag.`);
};

if (require.main === module) {
  const [command] = process.argv.slice(2);
  try {
    if (command === 'tag') tag();
    else fail('Usage: release.js tag');
  } catch (error) {
    fail(String(error.stderr || error.message).trim());
  }
}

module.exports = { releaseCommit };
