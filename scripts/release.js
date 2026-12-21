#!/usr/bin/env node
// The parts of a release that commit-and-tag-version leaves out (see Releasing in CLAUDE.md).
//
//   node scripts/release.js tag            tags the merged release commit on origin/main and pushes the tag
//   node scripts/release.js check <tag>    fails unless the tag is plugin.json's version
//   node scripts/release.js notes <tag>    prints that version's section of CHANGELOG.md
const fs = require('fs');
const { execFileSync } = require('child_process');

const RELEASE_SUBJECT = /^chore\(release\): v(\d+\.\d+\.\d+)$/;
const VERSION_HEADING = /^#{1,3} \[?(\d+\.\d+\.\d+)/;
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

// A version's section of the changelog without its heading, or null when there is nothing in it.
const notes = (changelog, version) => {
  const lines = changelog.split('\n');
  const versionAt = (line) => (line.match(VERSION_HEADING) || [])[1];
  const start = lines.findIndex((line) => versionAt(line) === version);
  if (start === -1) return null;
  const length = lines.slice(start + 1).findIndex((line) => versionAt(line));
  const section = lines.slice(start + 1, length === -1 ? undefined : start + 1 + length);
  return section.join('\n').trim() || null;
};

const check = (name) => {
  const { version } = JSON.parse(fs.readFileSync(PLUGIN, 'utf8'));
  if (name !== `v${version}`) fail(`The tag ${name} doesn't match version ${version} in ${PLUGIN}.`);
};

const printNotes = (name) => {
  const version = name.replace(/^v/, '');
  const text = notes(fs.readFileSync('CHANGELOG.md', 'utf8'), version);
  if (!text) fail(`CHANGELOG.md has nothing for version ${version}.`);
  console.log(text);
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
  const [command, name] = process.argv.slice(2);
  try {
    if (command === 'tag') tag();
    else if (command === 'check' && name) check(name);
    else if (command === 'notes' && name) printNotes(name);
    else fail('Usage: release.js tag | check <tag> | notes <tag>');
  } catch (error) {
    fail(String(error.stderr || error.message).trim());
  }
}

module.exports = { notes, releaseCommit };
