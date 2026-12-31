[![test](https://github.com/vanesterik/honeybees/actions/workflows/test.yml/badge.svg)](https://github.com/vanesterik/honeybees/actions/workflows/test.yml)
[![version](https://img.shields.io/badge/dynamic/json?url=https%3A%2F%2Fraw.githubusercontent.com%2Fvanesterik%2Fhoneybees%2Fmain%2F.claude-plugin%2Fplugin.json&query=%24.version&label=version&color=orange)](.claude-plugin/plugin.json)
[![Claude Code plugin](https://img.shields.io/badge/Claude%20Code-plugin-d97757)](https://claude.com/claude-code)
[![Node 22](https://img.shields.io/badge/node-22-339933?logo=node.js&logoColor=white)](https://nodejs.org)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)

<br>

<div align="center">

<img src="./honeybees.svg" alt="Honeybees: a straw skep, a traditional beehive" width="320">

</div>

# Honeybees

**Honeybees** is a [Claude Code](https://claude.com/claude-code) plugin for a role-based development flow on GitHub: **epic → spec → plan → build → review**, plus **`/honeybees:test`** for the whole project when you choose. Epic and spec are conversations with you, and so is the plan when you want it to be; build and review each run as their own agent with a fresh context. Autopilot takes a story from its approved spec to `main`. The GitHub issue, its pull request and a Project board are the only handoff between them.

## Motivation

One agent that designs, builds, tests and reviews its own work grades its own homework. Honeybees splits the work into agents that don't share a context and don't take each other's word for it. The thinking happens up front: the spec agrees with you what a story does and how to check it, the plan says how to build it. Then a builder that never saw how they came about carries out the plan test-first, and a reviewer reads the result as its future maintainer.

The workflow around them is deterministic: every role reads the same inputs from GitHub, checks the board before it starts, and hands over in a fixed format whose verdicts and counts are computed by scripts. What gets posted is short: one line with the counts, then only what needs attention.

## Name

A hive has no manager. Each worker takes one role and they coordinate through the comb itself: what one bee leaves behind tells the next what to do. Here the issue, its pull request and the board are the comb. The logo is a skep, the woven straw hive beekeepers used for centuries.

## Install

Honeybees needs, but doesn't install:

- [Superpowers](https://github.com/obra/superpowers): `/plugin install superpowers@claude-plugins-official`
- PM Skills' `epic-breakdown-advisor`, for `/honeybees:epic`: `/plugin install epic-breakdown-advisor@pm-skills`
- [GitHub CLI](https://cli.github.com) with Projects access: `gh auth refresh -s project`
- Node; for web projects, Playwright and the `playwright-cli` skill
- optionally, pattern skills in `~/.claude/skills` (such as `python-patterns`), which a plan can require

The repository is its own marketplace. Install it once per machine, at user level:

```
/plugin marketplace add vanesterik/honeybees
/plugin install honeybees@honeybees
```

Then run `/honeybees:init` in each project (see [Usage](#usage)). It enables the plugin, with auto-update, in the project's `.claude/settings.json`.

## Usage

1. **Set up the project.** Create a GitHub Project whose **Status** options are exactly `Backlog`, `Spec`, `Plan`, `Build`, `Review` and `Done`, then run `/honeybees:init <owner> <project-number>`. It writes `.claude/pipeline.json` (board IDs, start and test commands), adds a workflow section to `CLAUDE.md`, and asks whether `/honeybees:test` writes **integration**, **E2E** or **both** kinds of tests.
2. **Let the board move merged issues to Done.** On the board, choose **⋯** > **Workflows** > **Item closed**, set **Status** to **Done**, and turn it on. The PR says `Closes #<issue>`, so merging into `main` (the default branch) closes the issue. `/honeybees:init` warns when this is off.
3. **Write the epic** with `/honeybees:epic <research document>`. You cut it into vertical slices together and approve titles and order; it creates the epic and its stories as title-only sub-issues in **Backlog**.
4. **Write each spec** with `/honeybees:spec [issue]`: context, design and numbered acceptance criteria (`AC1`, `AC2`, ...) checkable from outside the code, written into the issue body. On your approval the issue moves to **Spec**. Past 8 criteria it offers to split the story.
5. **Write a plan with Claude** with `/honeybees:plan [issue]`, for a story whose plan you want to approve; autopilot plans the others itself: one task per commit, each with files, unit tests and criteria, plus the builder's model (`haiku` for small, unambiguous plans, otherwise `sonnet`) and the pattern skills it must load. It opens `feature/<issue>-<slug>` with a draft PR whose body is the plan. On your approval the issue moves to **Plan**.
6. **Build and review** from a fresh session (`/clear` first) with `/honeybees:build <issue>` and then `/honeybees:review <issue>`.
   - **The builder** rebases onto `main`, carries out the plan task by task test-first, pushes one commit per task, posts the build result, marks the PR ready and moves the issue to **Review**.
   - **The reviewer** reads the whole diff against the spec and plan, runs the tests itself, and posts a verdict. Blocking findings send the issue back to **Build**; run the builder again to rework them.
7. **Or run `/honeybees:autopilot`**, also from a fresh session, to plan, build, review and merge every story with an approved spec: the ones in **Plan** first, then the ones in **Spec**, each planned just before it is built. Your approval of the spec is the only gate, so keep a story you're not ready to ship in **Backlog**. The planner stops with a question where the spec leaves open what a user would notice, where the story needs a dependency or service it doesn't name or would lose data, or where the spec contradicts itself or the code; answer it with `/honeybees:plan <issue>`. The decisions it does make are listed in the PR and judged by the reviewer. A script merges only when the reviewer approved the head commit and CI is green. Findings go back to the builder up to `autopilot.maxReworks` times (default 2); the first stuck story ends the run with the `autopilot:stopped` label and a comment; one that stopped in **Build** moves back to **Plan**, since a plan that didn't hold up is the likely cause. The run ends with a digest, also [on Slack](#slack) if you like. Protect `main` if a person must merge.
8. **Merge** after an approval: review commit by commit and rebase-merge, so each task stays its own commit on `main`.
9. **Test the whole project** with `/honeybees:test`, for example at the end of an epic. The tester explores the flows across every story closed since the last run (`--all` for every story), updates the integration or E2E suite in a `test/<date>` pull request, and files each defect as a new story in **Backlog**. It never changes application code.

The roles don't all run on your session's model:

| Role | Model | Why |
| --- | --- | --- |
| Epic, spec, `/honeybees:plan` | your session's | The thinking happens there, with you. |
| Planner (`honeybees:planner`), under autopilot | your session's (`inherit`) | The same thinking, without you: it has to see what is yours to decide. |
| Builder (`honeybees:builder`) | `haiku` or `sonnet`, as the plan names; `sonnet` for rework | The largest share of the tokens, on a plan that leaves nothing to guess. |
| Reviewer (`honeybees:reviewer`) | your session's (`inherit`) | The only independent judgment before `main`, and autopilot's merge gate. |
| Tester (`honeybees:tester`) | `sonnet` | It checks against specs that are already written. |

The agents can't ask you anything mid-run: where a decision is needed, they stop and hand back. Run `/honeybees:status` to see where every issue stands and what to run next.

## Slack

Autopilot can tell you on Slack when it stops at a story, with the reason or the planner's question, and when a run is finished, with what it merged. This is optional:

1. In Slack, create an [incoming webhook](https://docs.slack.dev/messaging/sending-messages-using-incoming-webhooks) for the channel you want the messages in. A webhook posts to that one channel.
2. Put its URL in the project's `.env`. Keep that file out of git (`/honeybees:init` adds it to `.gitignore`): anyone with the URL can post to the channel.

   ```
   HONEYBEES_SLACK_WEBHOOK_URL=https://hooks.slack.com/services/...
   ```

Without the variable, or with an empty one, nothing is sent. A message that fails is a warning and never stops a run. You get no message when the session itself breaks off or waits for a permission.

## Board

The **Status** field is the workflow state. A story follows the solid arrows and stops at a dashed one:

```mermaid
flowchart TB
    Backlog["<b>Backlog</b><br/>title only"]
    Spec["<b>Spec</b><br/>spec in the issue body"]
    Plan["<b>Plan</b><br/>plan in the draft PR's body"]
    Done["<b>Done</b><br/>merged"]

    subgraph roles ["/honeybees:build and /honeybees:review, or /honeybees:autopilot: one agent per role, each with a fresh context"]
        Build["<b>Build</b><br/>implementation or rework"]
        Review["<b>Review</b><br/>final code review"]
    end

    Backlog -->|"/honeybees:spec, on your approval"| Spec
    Spec -->|"/honeybees:plan, on your approval, or /honeybees:autopilot"| Plan
    Plan -->|"the builder starts"| Build
    Build -->|"every task done"| Review
    Review -.->|"blocking findings"| Build
    Build -.->|"/honeybees:autopilot stops the story"| Plan
    Review -->|"you merge, or /honeybees:autopilot does; Item closed workflow"| Done
```

The spec is the issue body and the plan is the PR body; neither is a file in the repository. Build results, reworks and reviews are PR comments with a hidden marker (such as `<!-- role:review -->`), so the next role finds the latest one.

## Commands

| Command | What it does |
| --- | --- |
| `/honeybees:init <owner> <project>` | Sets up a repository: pipeline config, `CLAUDE.md` section, `.gitignore`, plugin settings |
| `/honeybees:epic <document>` | Splits a research document into an epic and its stories, with you |
| `/honeybees:spec [issue]` | Writes a story's spec and acceptance criteria with you |
| `/honeybees:plan [issue]` | Writes a story's plan with you and opens its branch and draft PR |
| `/honeybees:build <issue>` | Runs the builder: carries out the plan test-first, or reworks review findings |
| `/honeybees:review <issue or PR>` | Runs the reviewer: posts a verdict against the spec and plan |
| `/honeybees:autopilot` | Plans, builds, reviews and merges every story with an approved spec, then prints a digest |
| `/honeybees:status` | Shows every issue per column with its next command; changes nothing |
| `/honeybees:test [--all]` | Runs the tester on the whole project and files defects as stories |
| `/honeybees:test-user-story <issue or story>` | Exploratory testing of one story with an evidence report |
| `/honeybees:write-system-test` | Writes and stabilizes scripted integration or E2E tests |
| `/honeybees:get-user-story <issue>` | Reads an issue, its spec and its acceptance criteria |

## License

MIT; see [LICENSE](LICENSE).

## Credits

The tester and `test-user-story` stand on the work of [Tim Lolkema](https://github.com/tlolkema), who built and wrote about agentic testing with agent skills. Honeybees builds on his code and texts with his consent. Thanks, Tim, for sharing them so generously. ❤️

- `test-user-story`, `get-user-story` and the HTML test report come from [tlolkema/demo-webshop](https://github.com/tlolkema/demo-webshop). Honeybees adds criterion IDs, retries before recording a failure, a coverage table and a verdict computed by the generator; its other generators follow the same pattern.
- `write-system-test` comes from `write-e2e-test` in [tlolkema/skills-explained](https://github.com/tlolkema/skills-explained), made project-independent and extended with integration tests.

His articles explain the thinking behind it: [Using agent skills to write Playwright tests](https://tlolkema.substack.com/p/using-agent-skills-to-write-playwright) and [Why you should start using agentic testing](https://tlolkema.substack.com/p/why-you-should-start-using-agentic).
