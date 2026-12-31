---
name: autopilot
description: Plans, builds, reviews and merges every story with an approved spec, one story at a time - the Plan column first, then Spec, each top first - each role as its own agent in a fresh context. Merges only through pipeline.js merge, stops the whole run at the first story that can't get there, and ends with a digest written by a script. Run manually as /honeybees:autopilot.
disable-model-invocation: true
allowed-tools: Agent, Bash
---

# Autopilot

Take every story whose spec the developer approved all the way to `main` without the developer: plan, build, review and merge, one story after another. The stories in **Plan** go first, since they have a plan already; then those in **Spec**, each planned just before it is built, on a `main` that has every story before it. The developer's approval of the spec is the human gate. The planner stops where the spec leaves a decision to them. Autopilot replaces the merge gate with `pipeline.js merge`, which merges only when the reviewer approved the commit being merged and CI is green.

This session only starts the agents, reads the board between them, and calls `pipeline.js`. The board and the scripts decide whether to go on, not a reading of the reports. The developer has left the session running and is not watching: never ask them anything during the run.

This skill takes no arguments. Running it is the opt-in.

## Rules

- **Never do a role's work yourself**, before, between or after the agents. Don't fix code, tests, the branch or the pull request.
- **Merge only with `pipeline.js merge`.** Never run `gh pr merge` or push to `main` yourself.
- **One agent at a time**, one story at a time.
- **Only take stories from Plan and Spec**, and a stopped story the developer moved to Build to try again (step 2). Never take an issue from Backlog, and never start a story that is in Review when the run starts: the developer may be handling it.
- **The first story that can't get to `main` ends the run.** Later stories may depend on it.
- Script output is printed exactly as the script writes it: no rewording, no code block, nothing added.

In the commands below, `pipeline.js` stands for `node "${CLAUDE_SKILL_DIR}/../../scripts/pipeline.js"`.

## Run

### 1. Start

Note the start time. Every count and the digest are taken from it:

```bash
date -u +%Y-%m-%dT%H:%M:%SZ
```

### 2. Come back to a stopped run

```bash
pipeline.js resume
```

It prints what to do with the stories earlier runs stopped at (label `autopilot:stopped`) and clears the labels it no longer needs:

- `blocked` isn't empty: a stopped story is outside Build and Done, so the developer hasn't dealt with it yet. Start nothing. Print `pipeline.js digest --since <start> --blocked --markdown` and end the run.
- `resume` is a number: that story goes first, with a fresh rework budget.
- Otherwise go on with the queue.

### 3. Take the next story

Unless step 2 named a story to resume, read the queue:

```bash
pipeline.js queue Plan
```

Take the first issue in the list: the top of the column. If the list is empty, take the first one of the next column:

```bash
pipeline.js queue Spec
```

If that list is empty too, go to **Finish**.

### 4. Ship the story

Repeat until the story merges or stops:

1. Read the issue's column:

   ```bash
   pipeline.js column <n>
   ```

   It prints the column as JSON, whichever it is. It exits non-zero only when it can't read one, such as an issue that is not on the board: stop the story with its message.

2. Act on the column:

   | Column | Action |
   | --- | --- |
   | **Spec** | Start the `honeybees:planner` agent with the prompt `Issue: <n>`. Only for a story you took from the Spec queue; otherwise stop it: `#<n> moved to Spec during the run`. |
   | **Plan** or **Build** | Start the builder, as below. |
   | **Review** | Start the `honeybees:reviewer` agent with the prompt `Issue: <n>`. |
   | **Backlog** or **Done** | Stop the story: `#<n> moved to <column> during the run`. |

   **The builder** runs on the model the plan names, with its pattern skills. Each time you start it, read both:

   ```bash
   pipeline.js builder <n>
   ```

   Start the `honeybees:builder` agent with the Agent tool's `model` set to its `model` (`haiku` or `sonnet`; always `sonnet` for rework), and the prompt `Issue: <n>.`, followed by its `prompt` when that isn't null.

   Wait for each agent to finish before you read the column again.

3. After each agent, read the column again with `pipeline.js column <n>` and decide:

   | Agent | Column after it | Next |
   | --- | --- | --- |
   | planner | Plan | Start the builder. |
   | planner | anything else | Stop the story. The reason is the planner's `Question:` line without that word, whole; without such a line, its own stop, in one line. |
   | builder | Review | Start the reviewer. |
   | builder | anything else | Stop the story. The reason is the builder's own stop, in one line. |
   | reviewer | Review | Merge (below). `pipeline.js merge` checks the approval itself. |
   | reviewer | Build | Blocking findings: check the rework budget (below). |
   | any | another column | Stop the story. The reason is the role's own stop, in one line. |

   **Rework budget.** Run:

   ```bash
   pipeline.js reworks <n> --since <start>
   ```

   If `reworks` is less than `max`, start the builder again: it reworks the findings, then the reviewer runs again. Otherwise stop the story: `failed review after <max> reworks`.

   **Merge.** Run:

   ```bash
   pipeline.js merge <n>
   ```

   Give this Bash call a timeout of 600000 ms: it waits up to 8 minutes for running CI checks. If the only reason it gives is that CI checks are still running, run it once more, so CI gets about 15 minutes in all. It merges only the head commit it checked, and confirms on GitHub that the pull request merged. On exit 0 the story is merged: `Closes #<n>` closes the issue and the board moves it to Done. Go back to step 3 for the next story; both queues are read again, so a story approved during the run is included. On a non-zero exit, stop the story with its `reasons`, joined with `; `. A refusal by GitHub, such as branch protection that requires another reviewer, is one of those reasons.

### 5. Stop a story

When a story stops, record why on the issue and take it out of the queue, with the URL of the result that stopped it (the review, or none):

```bash
pipeline.js stop <n> --reason "<reason>" [--url <url>]
```

Then print the digest and, below it, the stopping role's report as the agent returned it, unchanged:

```bash
pipeline.js digest --since <start> --stopped <n> --markdown
```

That ends the run. A story that stopped in Build is moved to **Plan** by `stop`, and its label keeps the next run from retrying it before the developer has looked; a story that stopped anywhere else stays in its column, such as one in **Spec** whose planner has a question. Nothing is reverted.

## Finish

When both queues are empty, print the digest and end the run:

```bash
pipeline.js digest --since <start> --markdown --notify
```

`--notify` also tells the developer on Slack, when the project has a webhook; `stop` does so by itself. A `Slack message not sent` warning changes nothing about the run: print it below the digest and go on.

That is the whole output of a run that emptied the queues: the digest, nothing before or after it. Don't look into the branches, commits or code yourself: what the developer needs is in the digest.
