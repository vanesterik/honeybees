<!-- honeybees:workflow:start -->
## Team workflow (honeybees)

This project is built by one developer and Claude: epic -> spec -> plan -> build -> review. Epic, spec and plan are conversations with the developer, in their session: `/honeybees:epic` splits a product research document into an epic whose stories are its sub-issues, `/honeybees:spec` writes a story's spec into the issue body, and `/honeybees:plan` writes its plan into the body of a draft pull request. Build and review each run as their own agent with a **fresh context** (`honeybees:builder`, `honeybees:reviewer`), started one at a time by `/honeybees:build` and `/honeybees:review`. `/honeybees:autopilot` does the same for every story in Plan and then in Spec, top first; it has the `honeybees:planner` agent plan the ones in Spec, and also merges each story, but only through `pipeline.js merge`, which requires an approval on the pull request's head and green CI. The first story that can't get there, or whose planner has a question for the developer, ends the run. GitHub is the only handoff.

Testing the running system is not part of a story. The developer runs `/honeybees:test` when they choose (for example at the end of an epic): the `honeybees:tester` agent tests the whole project against the specs of the stories shipped since its last run (`/honeybees:test --all`: of every shipped story), revisits the integration or E2E suite in its own pull request, and files every defect as a new story in Backlog.

### Board

GitHub Project columns are the workflow state; IDs live in `.claude/pipeline.json` (written by `/honeybees:init`). A column says what a story has: a spec, then a plan. `/honeybees:status` shows every issue per column with the next command to run.

| Column | Meaning | Moved there by |
| --- | --- | --- |
| Backlog | A story with a title only, and every open epic | `/honeybees:epic`, or the developer |
| Spec | Approved spec in the issue body | `/honeybees:spec` once the developer approves the posted version (a revision waits for that in Backlog) |
| Plan | Plan in the draft PR's body: ready to build | `/honeybees:plan` once the developer approves, or autopilot's planner |
| Build | Building, or reworking review findings | the builder when it starts; the reviewer on rejection |
| Review | PR ready, final code review | the builder when every task is done |
| Done | Merged; an epic once all its stories are closed | the board's "Item closed" workflow |

The developer's approval of the spec is the human gate; a plan written with `/honeybees:plan` needs their approval too. A story autopilot couldn't get to `main` moves from Build to Plan with the `autopilot:stopped` label; moving it to Build is the signal to try again. One whose planner has a question stays in Spec with that label, and `/honeybees:plan` answers it.

### Conventions

- **Epics** carry the `epic` label; their stories are their sub-issues, in the order they are specified and built.
- **Branch:** `feature/<issue>-<slug>` (e.g. `feature/42-guest-checkout`), opened by `/honeybees:plan` with an empty `chore: plan #<issue>` commit that the builder drops.
- **The spec is the issue body, the plan the PR body; neither is a file in the repository.** This overrides any convention that commits specs or plans as files (such as `docs/specs/` and `docs/plans/`), and the file-saving steps of planning skills.
- **Markers:** the spec starts with `<!-- role:spec v1 -->` (a revision replaces the body with the next version), the plan with `<!-- role:plan -->`. The build result, a rework and the review are PR comments starting with `<!-- role:build -->` or `<!-- role:review -->`, each a single heading line with its counts, then only what needs attention.
- **The plan's header line** names the builder's model (`haiku` for a small plan, otherwise `sonnet`; rework always `sonnet`) and the pattern skills the builder and the reviewer load, and says `**Planned by:** autopilot` when the developer hasn't approved it.
- **PR body** contains `Closes #<issue>`, in the plan's header line.
- **Acceptance criteria** are part of the spec, numbered and testable from the outside:

  ```markdown
  <!-- role:spec v1 -->
  ## Context
  ...
  ## Acceptance criteria
  - AC1: A guest can complete checkout without creating an account
  - AC2: An invalid email address shows an inline error and blocks submission
  ```

  Every role refers to criteria by ID: plan tasks name the ones they serve, tests are tagged `@AC2`, review shows the ones not met, and `/honeybees:test` tests them against the running system.

### Testing responsibilities

- **Build** owns unit tests, written test-first. The builder and the reviewer run them with `unit.quietCommand` of `.claude/pipeline.json` (`pipeline.js unit-command` prints it), which shows only the failures and the totals.
- **`/honeybees:test`** owns the integration tests, the E2E tests, or both, as chosen at `/honeybees:init` (`pipeline.js test-kinds` prints the choice), and never changes application code or unit tests. The builder and the reviewer leave them alone.
- **A story never waits for integration or E2E tests.** Keep them out of the checks a story's PR must pass; a story that breaks one is dealt with by the next `/honeybees:test`.

### Integration testing

<!-- Kept by /honeybees:init when the project has integration tests, removed otherwise; adjust as needed. write-system-test reads this section. -->

- Integration test directory: see `integration.dir` in `.claude/pipeline.json`
- Run every integration test: see `integration.runCommand` in `.claude/pipeline.json`
- How the tests start or call the system: `<the process, server or client they drive>`
- Test data: `<where it comes from>`

### E2E testing

<!-- Kept by /honeybees:init when the project has E2E tests, removed otherwise; adjust as needed. write-system-test reads this section. -->

- E2E directory: `e2e/` (fixtures in `e2e/fixtures/`, API fixture in `e2e/fixtures/api.ts`)
- Translations: `<path to messages file, or "none">`; helper: `<translation helper name>`
- UI components: `<path>`
- API layer: `<GraphQL services / REST routes path>`
- Start the app for testing: see `test.start` in `.claude/pipeline.json`
- Test users and data: `<where they come from>`
<!-- honeybees:workflow:end -->
