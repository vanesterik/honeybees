<img src="./honeybees.svg" alt="Honeybees: a straw skep, a traditional beehive" width="160">

# Honeybees

**Honeybees** is a [Claude Code](https://claude.com/claude-code) plugin for a role-based development flow on GitHub: **epic → spec → plan → build → review**, plus **`/honeybees:test`**, which tests the whole project when you choose. Epic, spec and plan are conversations with you, in your session; build and review each run as their own agent with a fresh context, one after the other, from a single command. The GitHub issue, its pull request and a Project board are the only handoff between them.

## Motivation

One agent that designs, builds, tests and reviews its own work in a single conversation grades its own homework. Its context fills up with its own reasoning, and the further a session runs, the less that reasoning is questioned. Honeybees splits the work into agents that don't share a context and don't take each other's word for it. The thinking happens up front, with you: the spec agrees what a story does and how to check it, the plan says how to build it, task by task. Then a builder that never saw that conversation carries the plan out test-first, on a model sized to the plan, and a reviewer reads the result as someone who has to maintain it next year. When you choose, for example at the end of an epic, the tester checks the running system as a whole against every shipped story's criteria and turns what it finds into new stories.

The workflow around them is deterministic. Every role reads the same inputs from GitHub, checks the board before it starts, and hands over through a fixed format: verdicts, coverage and counts are computed by scripts, not written by the agent. And what the scripts post is short: one heading line with the counts, then only what needs attention. Acceptance criteria are written out once, in the spec; after that you see only the ones that aren't met.

## Name

A hive has no manager. Its workers each take one role (they build comb, nurse, guard, forage) and they coordinate through the comb itself, not by talking to each other: what one bee leaves behind tells the next what to do. This plugin works the same way. Each role does one job in its own context, and the issue, its pull request and the board are the comb they hand over through. The logo is a skep, the woven straw hive beekeepers used for centuries.

The plugin was called **unity** up to version 0.19.0. Run `/honeybees:init` once in a project set up under the old name: it renames the workflow section in `CLAUDE.md` in place, keeping your values, and swaps the `unity` entries in `.claude/settings.json` for `honeybees`.

## Install

Honeybees builds on these, which it doesn't install itself:

- [Superpowers](https://github.com/obra/superpowers), for brainstorming, plans, test-driven development and code review: `/plugin install superpowers@claude-plugins-official`
- PM Skills' `epic-breakdown-advisor`, for `/honeybees:epic`: `/plugin install epic-breakdown-advisor@pm-skills`, enabled in the session you run it in. Without it `/honeybees:epic` stops and says so.
- [GitHub CLI](https://cli.github.com) (`gh`) with access to Projects: `gh auth refresh -s project`
- Node
- for web projects: Playwright and the `playwright-cli` skill
- optionally, pattern skills in `~/.claude/skills` (such as `python-patterns` or `react-patterns`): a plan names the ones its builder must load

The repository is its own marketplace.

**First time on a machine**, install it at user level, so `/honeybees:init` is available before a project is set up:

```
/plugin marketplace add vanesterik/honeybees
/plugin install honeybees@honeybees
```

**Per project**, run `/honeybees:init` once (see [Usage](#usage)). It adds this to the project's `.claude/settings.json`, so the plugin is enabled for that repository and stays up to date:

```json
{
  "extraKnownMarketplaces": {
    "honeybees": { "source": { "source": "github", "repo": "vanesterik/honeybees" }, "autoUpdate": true }
  },
  "enabledPlugins": { "honeybees@honeybees": true }
}
```

## Usage

1. **Set up the project.** Create a GitHub Project with a **Status** field whose options are exactly `Backlog`, `Spec`, `Plan`, `Build`, `Review` and `Done`. On a board from before 0.21.0, rename `Design` to `Spec` and add `Plan` between `Spec` and `Build`. Then, in Claude Code in the repository:

   ```
   /honeybees:init <owner> <project-number>
   ```

   It writes `.claude/pipeline.json` with the board's IDs, the project's start and test commands and a quiet form of its unit test command (failures and totals only, which is all the builder and the reviewer read of a run), adds a workflow section to `CLAUDE.md` and `artifacts/` to `.gitignore`, and enables the plugin. It also asks which tests `/honeybees:test` writes: **integration** tests, **E2E** tests through the browser, or **both**. Run it again to change the choice.

2. **Let the board move merged issues to Done.** GitHub's API can't configure this, so you set it once by hand: open the board, choose **⋯** > **Workflows** > **Item closed**, **Edit**, keep the filter on issues, set **Status** to **Done**, and choose **Save and turn on workflow**. The plan's header line has `Closes #<issue>`, so merging the PR into `main` closes the issue, and the workflow moves it to Done. `main` must be the default branch. `/honeybees:init` warns when the workflow is off.

3. **Write the epic**, from a product research document:

   ```
   /honeybees:epic <research document>
   ```

   With PM Skills' `epic-breakdown-advisor`, you cut the epic into vertical slices: stories that each ship something a user can use. You approve the titles and their order. It creates the epic (label `epic`) and each story as a title-only issue, all in **Backlog**, with the stories as the epic's sub-issues in that order: the order they are specified and built in. Without an epic, write a story as an issue in Backlog yourself.

4. **Write each story's spec:**

   ```
   /honeybees:spec [issue]
   ```

   Without an issue it takes the epic's next story without a spec. With Superpowers' brainstorming, it works out the spec with you: context, design, and numbered acceptance criteria (`AC1`, `AC2`, ...) that can be checked from outside the code; out of scope and risks when there is something to say. A script assembles it, and it replaces the issue body, marked `<!-- role:spec v1 -->`. You read it on GitHub and approve it in the conversation; then the issue moves to **Spec**. Changes go up as the next version. Past 8 criteria it asks whether to split the story.

5. **Write each story's plan:**

   ```
   /honeybees:plan [issue]
   ```

   With Superpowers' writing-plans, against the code and the plans of the stories ahead of it, it writes the plan: one task per commit, each with its files, unit tests and criteria. It names the builder's model (`haiku` for a plan of at most 4 tasks over 6 files that leaves nothing to guess, otherwise `sonnet`) and the pattern skills the builder must load. It opens `feature/<issue>-<slug>` and a draft pull request whose body is the plan: one header line, a task index, and each task folded. You read it on GitHub and approve it in the conversation; then the issue moves to **Plan**.

6. **Ship it**, from a fresh session: run `/clear` first, or open a new session.

   ```
   /honeybees:ship <issue>
   ```

   Spec and plan are on GitHub, and that is all the roles read. A session that still holds those conversations would send them along again on every turn of the run, for nothing.

   This runs the builder and the reviewer one after the other, each as its own agent with a fresh context. After each agent it reads the board, and goes on only if the issue moved to the next column. At the end it prints one line per role with its result and link, then the column and the next step, written by a script from what the roles posted.

   - **The builder** (`honeybees:builder`) runs on the model the plan names, and loads every pattern skill the plan names before its first task. It moves the issue to **Build**, rebases the branch onto the latest `main`, checks the plan against the code as it is now, and carries it out task by task with unit tests written first, pushing each task as its own commit (the empty `Plan #<issue>` commit the plan step needed is dropped). At handover it posts the build result on the PR, one line with the commit count, the unit tests and the head commit, plus only the criteria no unit test reaches and its deviations from the plan, marks the PR ready, and moves the issue to **Review**. A script refuses the handover if the skills it loaded aren't the plan's.
   - **The reviewer** (`honeybees:reviewer`) reads the whole diff once against the spec and the plan, runs the unit tests itself, and posts a verdict: one line with every count, then only the criteria not met, the blocking findings, and the suggestions folded. Blocking findings send the issue back to **Build**. An approval leaves it in **Review**, ready for you.

7. **If it stops early**, its report says why. Blocking findings put the issue back in **Build**: run `/honeybees:ship <issue>` again, and the builder reworks the findings (always on `sonnet`) before review runs again. Each role runs at most once per `/honeybees:ship`. To run a single role, use `/honeybees:build` or `/honeybees:review`.

8. **Or let autopilot ship and merge them all**, also from a fresh session:

   ```
   /honeybees:autopilot
   ```

   It takes every story in **Plan**, top of the column first (drag the cards to set the order), runs the builder and reviewer on each as `/honeybees:ship` does, and merges it. The merge gate is a check a script enforces: `pipeline.js merge` rebase-merges a pull request only when the reviewer's approval is on its head commit and CI is green, waiting up to 8 minutes for running checks. When a story merges, the issue closes and moves to **Done**, its epic closes once its last story has, and the next story starts from the updated `main`. Leave the session open while it runs.

   - **Rework.** Blocking findings go back to the builder up to `autopilot.maxReworks` times (in `.claude/pipeline.json`, default 2).
   - **The first stuck story ends the run**, because stories planned together usually depend on each other. The story gets the `autopilot:stopped` label and a comment saying why; one that stopped in Build moves to **Plan**, since a plan that didn't hold up is the likely cause.
   - **Coming back.** Revise the plan with `/honeybees:plan`, or move the story to **Build** to try it again as it is, then run `/honeybees:autopilot` again: it goes first. While a stopped story is still in Plan or Review, autopilot starts nothing and says so.
   - **The digest.** The run ends with one summary written by a script: each merged story with its PR and the commit range it landed on `main`, the story it stopped at with every role result of the run, and what still waits in **Plan**.
   - **Where a person must merge**, protect `main` on GitHub. Autopilot then stops at the refused merge instead of going around it.

9. **Merge**, after `/honeybees:ship` (autopilot merges for you). Review the pull request commit by commit and merge it with a rebase, so each task stays its own commit on `main`.

10. **Test the whole project**, when you choose, for example at the end of an epic:

    ```
    /honeybees:test
    ```

    The tester (`honeybees:tester`) starts the system and reads the spec of every story closed since the last test run (`--all`: every closed story). It explores the main flows across stories, plus a smoke set, and looks for contradictions between stories' rules. Then it revisits the integration or E2E suite the project chose, in a `test/<date>` branch and pull request for you to review and merge. Every defect it finds becomes a new story in **Backlog**. It never changes application code, and a hook blocks its edits outside `test.writablePaths` while it runs.

**Which model each role runs on.** Most of a story's tokens go to the build, so the roles don't all run on your session's model:

| Role | Model | Why |
| --- | --- | --- |
| Epic, spec, plan (`/honeybees:epic`, `/honeybees:spec`, `/honeybees:plan`) | your session's model | They are conversations in your own session, where the thinking happens. |
| Builder (`honeybees:builder`) | `haiku` or `sonnet`, as the plan names; `sonnet` for rework and when started by hand (its `model:` line) | It carries out an approved plan test-first: the largest share of the work, and the one that needs the most capable model least, the smaller the plan. |
| Reviewer (`honeybees:reviewer`) | your session's model (`inherit`) | Its verdict is the only independent judgment between a build and `main`, and under `/honeybees:autopilot` it is the merge gate. |
| Tester (`honeybees:tester`) | `sonnet` | It checks the system against specs that are already written. |

The agents can't ask you anything mid-run: where a role needs a decision, it stops and hands back. Each role also checks the board first, so a role started on an issue in the wrong column stops. To see where every issue stands and what to run next, without opening GitHub, run `/honeybees:status`.

## Board

The board's **Status** field is the workflow state. A column says what a story has: a spec, then a plan. It follows the solid arrows and stops at a dashed one:

```mermaid
flowchart TB
    Backlog["<b>Backlog</b><br/>title only"]
    Spec["<b>Spec</b><br/>spec in the issue body"]
    Plan["<b>Plan</b><br/>plan in the draft PR's body"]
    Done["<b>Done</b><br/>merged"]

    subgraph ship ["/honeybees:ship or /honeybees:autopilot: one agent per role, each with a fresh context"]
        Build["<b>Build</b><br/>implementation or rework"]
        Review["<b>Review</b><br/>final code review"]
    end

    Backlog -->|"/honeybees:spec, on your approval"| Spec
    Spec -->|"/honeybees:plan, on your approval"| Plan
    Plan -->|"the builder starts"| Build
    Build -->|"every task done"| Review
    Review -.->|"blocking findings"| Build
    Review -->|"you merge, or /honeybees:autopilot does; Item closed workflow"| Done
```

`/honeybees:epic` adds stories to **Backlog**, and so does `/honeybees:test`, for every defect it finds. An epic stays in Backlog until its last story closes, then moves to Done.

The spec is the issue body (`<!-- role:spec v<n> -->`) and the plan is the PR body (`<!-- role:plan -->`); neither is a file in the repository. The build result, reworks and the review are PR comments, each starting with a hidden marker (`<!-- role:review -->`), so the next role finds the latest one.

## Commands

| Command | What it does |
| --- | --- |
| `/honeybees:init <owner> <project>` | Sets up a repository: `.claude/pipeline.json` with the board IDs, the detected start and test commands, the quiet unit test command and the chosen kinds of tests, the `CLAUDE.md` workflow section, `.gitignore`, plugin settings |
| `/honeybees:epic <document>` | Splits a product research document into an epic and its stories with you, and creates them: the stories as the epic's title-only sub-issues, in order, in Backlog |
| `/honeybees:spec [issue]` | Works out a story's spec and acceptance criteria with you, writes it into the issue body, and moves the issue to Spec once you approve the posted version |
| `/honeybees:plan [issue]` | Writes a story's plan with you, opens its branch and draft PR with the plan as the body, names the builder's model and skills, and moves the issue to Plan once you approve |
| `/honeybees:ship <issue>` | Runs the builder and reviewer agents one after the other, from the issue's current column, as long as each one moves it on |
| `/honeybees:autopilot` | Builds, reviews and merges every story in Plan, top first, through `pipeline.js merge`; stops the run at the first story that can't get to `main` and ends with a digest |
| `/honeybees:status` | Shows every issue on the board per column, with its pull request, latest result and next command, and warns about what the columns don't show; changes nothing |
| `/honeybees:build <issue>` | Runs the builder agent on the plan's model: carries out the plan task by task with test-first unit tests, posts the build result, and moves the issue to Review; also reworks review findings |
| `/honeybees:review <issue or PR>` | Runs the reviewer agent: reviews the whole pull request against the spec and the plan, posts a verdict, and sends the issue back to Build or leaves it ready to merge |
| `/honeybees:test [--all]` | Runs the tester agent on the whole project, when you choose: reads the specs of the stories shipped since the last run, explores the flows across them, revisits the integration or E2E suite in a pull request, and files every defect as a story in Backlog |
| `/honeybees:test-user-story <issue or story>` | Exploratory testing of one story with an evidence report, run by hand |
| `/honeybees:write-system-test` | Writes and stabilizes scripted integration or E2E tests of the system as a whole, used by the tester; also usable on its own |
| `/honeybees:get-user-story <issue>` | The issue, its spec and its acceptance criteria, as the other skills use them |

## License

This project is licensed under the MIT License - see the [LICENSE](LICENSE) file for details.

## Credits

The tester and `test-user-story` stand on the work of [Tim Lolkema](https://github.com/tlolkema), who built and wrote about agentic testing with agent skills. Honeybees builds on his code and texts with his consent. Thanks, Tim, for sharing them so generously. ❤️

- `test-user-story`, from [tlolkema/demo-webshop](https://github.com/tlolkema/demo-webshop): deriving test cases from a user story, executing them with `playwright-cli`, and the rules for framing screenshot and video evidence. Honeybees adds criterion IDs on every case, retrying a failure before recording it, and command-line checks.
- The test report, from the same repository: the HTML template and the generator that fills it from the run's data. Honeybees adds the acceptance-criteria coverage table, a verdict computed by the generator instead of supplied by the agent, and the markdown summary posted on the pull request. The review, build, plan and spec generators follow the same pattern.
- `write-system-test`, from his `write-e2e-test` in [tlolkema/skills-explained](https://github.com/tlolkema/skills-explained): turning an executed case into a scripted Playwright test and repeating it until it is stable. Honeybees moves the project-specific paths into `CLAUDE.md` and `.claude/pipeline.json`, so it works across repositories, adds integration tests as a kind the project can choose instead of or next to E2E, and reports a test that stays flaky instead of hiding it.
- `get-user-story`, from demo-webshop, rewritten to read the issue, its spec and its acceptance criteria from GitHub.

His articles explain the thinking behind it: [Using agent skills to write Playwright tests](https://tlolkema.substack.com/p/using-agent-skills-to-write-playwright) and [Why you should start using agentic testing](https://tlolkema.substack.com/p/why-you-should-start-using-agentic).
