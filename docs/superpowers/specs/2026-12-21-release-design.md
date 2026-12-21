# Releases from the commits

**Status:** approved by Koen on 2026-12-21

## Why

Honeybees has no release process: the version and the changelog are edited by hand, and there are no tags. The version, changelog, tag and release should follow from the commits, as in [provincie-utrecht/design-system](https://github.com/provincie-utrecht/design-system).

## Approaches

1. **Conventional Commits with `commit-and-tag-version` (picked by Koen).** The commits decide the version and the changelog. Every commit subject in this repository changes form.
2. A small script over a hand-written `## Unreleased` section. Commits stay plain sentences and nothing is installed, but the version and the text remain hand work.

## Design

**Commits.** `feat: add x`, `fix: ...`, `docs: ...`, with `BREAKING CHANGE:` in the footer. Husky runs commitlint (`config-conventional` and the design system's subject-case rule) on `commit-msg`, and `npm test` on `pre-commit`. Existing history stays as it is.

**`npm run release`** runs `commit-and-tag-version` on a `release/<version>` branch. It reads and bumps `.claude-plugin/plugin.json`, the only file with the version, adds a section to `CHANGELOG.md`, and commits `chore(release): v<version>`. It doesn't tag: a rebase merge gives the commit a new SHA. Below 1.0.0 the tool makes a breaking change a minor release and everything else, `feat` included, a patch.

**`npm run release:tag`** runs after that pull request is merged. It finds the release commit on `origin/main`, tags it `v<version>` and pushes only the tag. It refuses when there is no such commit, when `plugin.json` at that commit has another version, or when the tag exists. The design system does this step with four commands typed by hand.

**`.github/workflows/release.yml`** runs on a `v*.*.*` tag: check the tag against `plugin.json`, run `npm test`, then create a GitHub Release with that version's section of `CHANGELOG.md` as its notes. There is no npm package to publish; Claude Code installs from the repository.

**`CLAUDE.md`** (new) records the commands, the commit convention and the release procedure.

## First release

This lands first. Then #38 is rebased onto it, its commit renamed to `chore(release): v0.22.0`, and its hand-written changelog kept as the history. Tagging it makes 0.22.0 the first release through the workflow, and gives the tool the tag it counts from. The tool rewrites the changelog's introduction on every release, so that text moves into `.versionrc.json`.

## Not included

- Tags for versions before 0.22.0.
- Linting commits in CI. As in the design system, only the local hook checks them, so a commit made on github.com is not checked.
- Imposing Conventional Commits on projects that use the plugin.

## Left to the builder

Where the scripts live, their tests, and pinning versions. `prepare` must not fail where dev dependencies aren't installed.
