# Changelog

All notable changes to Honeybees. The version is the one in `.claude-plugin/plugin.json`. Until 1.0, a minor version may break what came before it.

Versions after 0.22.0 are generated from the commits. 0.22.0 was written by hand, and the versions before it were reconstructed from the git history. Versions the history doesn't mark (0.4.0 to 0.8.0, 0.10.0) are folded into the next one it does.

## [0.22.2](https://github.com/vanesterik/honeybees/compare/v0.22.1...v0.22.2) (2026-12-31)

### Features

* add a planner agent ([370fb8c](https://github.com/vanesterik/honeybees/commit/370fb8ca3e0eded6d0ea0e0038daf43655c11073))
* let autopilot plan the stories in Spec ([a31ca52](https://github.com/vanesterik/honeybees/commit/a31ca529b4db4874f47a8f6202fbc5106e44a3f0))
* report to Slack when autopilot stops or finishes ([802714a](https://github.com/vanesterik/honeybees/commit/802714a47b79f143622017fac05c5c322b85dd6a))

### Bug Fixes

* keep every agent in the checkout it started in ([940f9cd](https://github.com/vanesterik/honeybees/commit/940f9cd4cebf6b08d522db7a6f1be55a54c9349b))
* send a stopped story in Plan to its plan, also when its PR is a draft ([893ae1a](https://github.com/vanesterik/honeybees/commit/893ae1abfebf69c08a805a0e80e0ce076da3d2bd))
* take the stopped label off when a partly built story is planned again ([1d43e87](https://github.com/vanesterik/honeybees/commit/1d43e8788d187e4f27e41b1065c4c6005bbea5d4))

## [0.22.1](https://github.com/vanesterik/honeybees/compare/v0.22.0...v0.22.1) (2026-12-21)

### Bug Fixes

* drop a stopped build's commits when its plan is revised ([410b063](https://github.com/vanesterik/honeybees/commit/410b0635ebc3b1576df1bcb84baa9b4d3fe603a3))
* make the plan commit a conventional commit ([380dbc5](https://github.com/vanesterik/honeybees/commit/380dbc58a3028c59d23e953d06d5887170cbbe01))

## [0.22.0] - 2026-12-21

### Removed

- `/honeybees:ship`, with the summary it printed (`pipeline.js summary`). Use `/honeybees:build` and `/honeybees:review`, or `/honeybees:autopilot`.
- Reading the formats from before the epic, spec and plan flow: design comments, acceptance criteria from a bare issue body, field-style build, rework and review posts, the plan as a PR comment, role output in issue comments, the hint for a board with a Design column, and the move from unity to honeybees in `/honeybees:init`.

### Fixed

- A story autopilot stopped after its build can be revised with `/honeybees:plan`: on approval the old build's commits are dropped, the PR is a draft again and the `autopilot:stopped` label comes off.
- A second review reads the build result and the latest rework separately, so the builder's deviations aren't lost after a rework.
- The handover scripts count the branch's commits from `origin/main`, so a local `main` that wasn't pulled adds no other story's commits.
- A task without lines, and a section after the last task, survive the plan's round trip through the PR body.
- `/honeybees:spec` and `/honeybees:plan` read the column without a check that fails on a normal path.
- The stop comment says where a story that didn't move stands.

### Changed

- A shorter README with badges and a larger, centred logo. The board diagram shows autopilot moving a story that stopped in Build back to Plan.
- Releases are made from the commits: each version has a tag and a GitHub Release with its changelog section.

## [0.21.0] - 2026-12-18

### Added

- `/honeybees:epic`: splits a research document into an epic and its stories, created as title-only sub-issues in Backlog.
- `/honeybees:plan`: the plan as the draft PR's body, naming the builder's model and pattern skills.

### Changed

- The Design column is replaced by Spec and Plan; the flow is now epic → spec → plan → build → review.
- The spec is written into the issue body.
- The builder builds from the posted plan, starts on the plan's model with its pattern skills, and posts the build result as a short comment.
- The review shows only what needs work.

## [0.20.0] - 2026-12-17

### Changed

- The plugin is renamed from unity to honeybees, with a skep as its logo.

## [0.19.0] - 2026-11-18

### Changed

- The builder and the reviewer load the language's pattern skill.

### Fixed

- Autopilot reads the column without a check that failed on every handover.

## [0.18.0] - 2026-11-18

### Changed

- The PR body shows each criterion's wording and commits; the review shows each criterion's wording with its code folded below.

## [0.17.0] - 2026-11-15

### Added

- `pipeline.js unit-command`: the quiet unit test command the builder and the reviewer run.

### Changed

- The builder and the tester run on `sonnet`; the README says which model each role runs on.
- A design with more than 8 acceptance criteria asks whether to split the story.
- The reviewer reads the pull request's diff once.
- `/unity:test` reads only the stories closed since the last test run.
- The pull request body is written once, at handover.

## [0.16.0] - 2026-11-09

### Changed

- `/unity:test` tests the whole project when you choose and files what it finds as new stories.
- The builder hands over to Review, and the reviewer only reviews.

### Removed

- The per-story test result.

## [0.15.0] - 2026-11-05

### Added

- `/unity:init` asks for integration tests, E2E tests or both; `write-e2e-test` becomes `write-system-test`.

## [0.14.0] - 2026-11-05

### Changed

- The builder writes its own plan against the `main` it builds on.
- The review, test, rework and plan posts share one layout.
- The test role's tests are called integration or E2E tests throughout.

## [0.13.0] - 2026-11-05

### Changed

- `/unity:design` stops at the design; the plan is the builder's.

## [0.12.0] - 2026-11-05

### Added

- `/unity:autopilot`, which builds, tests, reviews and merges every approved story, with `pipeline.js merge` as its gate and a digest at the end.

## [0.11.0] - 2026-11-04

### Changed

- The design is posted on GitHub for review before you approve it.

## [0.9.0] - 2026-11-04

### Added

- Build, test and review run as agents with a fresh context.
- `/unity:ship`, which runs build, test and review in one go, ending with a summary of the commits since each role last signed off.
- `/unity:status`, a read-only board overview.
- Generated PR body, rework and design comments.

## [0.3.0] - 2026-11-02

### Added

- A generated review comment.
- `npm test`, run on every pull request.

### Fixed

- Sturdier pipeline helpers: `gh` and `git` run in the project root, and a `gh` failure no longer reads as "no PR yet".

## [0.2.0] - 2026-11-02

### Added

- All four roles: design, build, test and review, each named after its board column.
- `/unity:init` warns when merged issues won't reach Done.

## [0.1.0] - 2026-10-31

### Added

- The first plugin, then called agent-team: a QA role and `init`.

[0.22.0]: https://github.com/vanesterik/honeybees/compare/c94d519...v0.22.0
[0.21.0]: https://github.com/vanesterik/honeybees/compare/2d8f240...c94d519
[0.20.0]: https://github.com/vanesterik/honeybees/compare/f732481...2d8f240
[0.19.0]: https://github.com/vanesterik/honeybees/compare/e601a83...f732481
[0.18.0]: https://github.com/vanesterik/honeybees/compare/42a2fb0...e601a83
[0.17.0]: https://github.com/vanesterik/honeybees/compare/85c1927...42a2fb0
[0.16.0]: https://github.com/vanesterik/honeybees/compare/0780d87...85c1927
[0.15.0]: https://github.com/vanesterik/honeybees/compare/855f078...0780d87
[0.14.0]: https://github.com/vanesterik/honeybees/compare/f3cc19b...855f078
[0.13.0]: https://github.com/vanesterik/honeybees/compare/6c1f482...f3cc19b
[0.12.0]: https://github.com/vanesterik/honeybees/compare/ce98c8b...6c1f482
[0.11.0]: https://github.com/vanesterik/honeybees/compare/5bccab5...ce98c8b
[0.9.0]: https://github.com/vanesterik/honeybees/compare/b35b04e...5bccab5
[0.3.0]: https://github.com/vanesterik/honeybees/compare/5b048e9...b35b04e
[0.2.0]: https://github.com/vanesterik/honeybees/compare/b404c05...5b048e9
[0.1.0]: https://github.com/vanesterik/honeybees/commit/b404c05
