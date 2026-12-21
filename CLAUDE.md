# CLAUDE.md

Honeybees is a Claude Code plugin. `README.md` describes what it does; this file holds what working on the plugin itself needs.

## Commands

```bash
npm install           # dev tools and the Husky hooks; the plugin itself has no dependencies
npm test              # every test (node --test); needs no npm install, and CI runs it without one
npm run release       # on a release branch: bump plugin.json, add to CHANGELOG.md and commit, without tagging
npm run release:tag   # after the release is merged: tag its commit on origin/main and push the tag
```

## Commits

Commits follow [Conventional Commits](https://www.conventionalcommits.org): the version and `CHANGELOG.md` are made from them.

- `feat:` and `fix:` appear in the changelog. `docs:`, `test:`, `build:`, `ci:`, `refactor:` and `chore:` don't.
- The subject starts in lower case: `feat: add a digest`, not `feat: Add a digest`.
- A change that breaks what users have, such as a removed command, gets a `BREAKING CHANGE: <what to do instead>` footer.

Husky runs `npm test` before each commit and commitlint on its message. A commit made on github.com skips both, so write its message in this form by hand; the changelog leaves out a message it can't read.

This convention is for this repository only. The plugin doesn't impose it on projects that use it.
