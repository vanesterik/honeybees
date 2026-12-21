# CLAUDE.md

Honeybees is a Claude Code plugin. `README.md` describes what it does; this file holds what working on the plugin itself needs.

## Commands

```bash
npm install           # dev tools and the Husky hooks; the plugin itself has no dependencies
npm test              # every test (node --test); needs no npm install, and CI runs it without one
npm run release       # on a release branch: bump plugin.json, add to CHANGELOG.md and commit, without tagging
npm run release:tag   # after the release is merged: tag its commit on origin/main and push the tag
```

npm only runs the dev tools here. Honeybees is not an npm package and nothing is published to npm: users install it through Claude Code, from this repository, and a release is a tag with a GitHub Release page.

`package-lock.json` is ignored on purpose. Claude Code runs an npm install for a plugin that has a `package.json` and a lockfile, so a committed one would download the dev tools to every user's machine. `package.json` pins their exact versions instead.

## Commits

Commits follow [Conventional Commits](https://www.conventionalcommits.org): the version and `CHANGELOG.md` are made from them.

- `feat:` and `fix:` appear in the changelog. `docs:`, `test:`, `build:`, `ci:`, `refactor:` and `chore:` don't.
- The subject starts in lower case: `feat: add a digest`, not `feat: Add a digest`.
- A change that breaks what users have, such as a removed command, gets a `BREAKING CHANGE: <what to do instead>` footer.

Husky runs `npm test` before each commit and commitlint on its message. A commit made on github.com skips both, and so does one in a new git worktree until `npm install` has run there. Write such a message in this form by hand; the changelog leaves out a message it can't read.

This convention is for this repository only. The plugin doesn't impose it on projects that use it.

## Releasing

Release only when Koen asks. Nothing is pushed to `main` directly: the release commit goes through a pull request, and only the tag is pushed.

1. On an up-to-date `main`, preview the version and its changelog section: `npx commit-and-tag-version --dry-run`. Below 1.0.0, a breaking change makes a minor release and everything else, `feat:` included, a patch.
2. `git switch -c release/<version>`, then `npm run release`. When Claude makes the commit, it adds its attribution by overriding the message, with the `Co-Authored-By` line after a blank line:

   ```bash
   npm run release -- --releaseCommitMessageFormat "chore(release): v{{currentTag}}

   Co-Authored-By: ..."
   ```

   If the commit fails, for example on a test, undo the bump before trying again, or the next run skips a version: `git restore --staged --worktree .claude-plugin/plugin.json CHANGELOG.md`.

3. Open a pull request titled `chore(release): v<version>`. Merge it with a rebase, which keeps the subject that the next step looks for.
4. `npm run release:tag` tags the merged commit and pushes the tag.
5. `.github/workflows/release.yml` checks the tag against `plugin.json`, runs the tests and creates the GitHub Release from the changelog section. Follow it with `gh run watch`.

If the workflow fails before it creates the release:

- **A temporary cause:** re-run it.
- **The workflow itself is broken, but the version is good:** keep the tag, since the next version is counted from it. Create the release by hand, and fix the workflow separately:

  ```bash
  node scripts/release.js notes v<version> > <file>
  gh release create v<version> --verify-tag --title v<version> --notes-file <file>
  ```

- **The version itself is bad:** delete the tag (`git push origin :refs/tags/v<version>` and `git tag -d v<version>`), fix the cause in a new pull request that also removes the abandoned section from `CHANGELOG.md`, and make the next release. `release:tag` tags the release commit itself, so a fix that lands after it isn't in that version.

A release with only `docs:`, `test:`, `ci:` and similar commits has an empty changelog section, and the workflow refuses it: there is nothing in it for users.
