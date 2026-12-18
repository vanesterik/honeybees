---
name: ship
description: Runs build and review on an issue with an approved plan one after the other, each as its own agent in a fresh context, for as long as each one moves the issue on. Starts from the issue's current column and stops at the first role that doesn't. Run manually as /honeybees:ship <issue>.
disable-model-invocation: true
allowed-tools: Agent, Bash
---

# Ship

Take an issue from its approved plan to a reviewed pull request, without the developer starting each role. Each role runs as its own agent with a fresh context, so no role sees another's reasoning or this conversation. This session only starts them, reads the board in between, and collects their reports. The board decides whether to go on, not a reading of the reports.

ISSUE: $ARGUMENTS (an issue number or `#42`)

If ISSUE is empty, stop and ask which issue to ship. Don't pick one from the board.

## Run

Note the time the run starts, for the summary at the end:

```bash
date -u +%Y-%m-%dT%H:%M:%SZ
```

Then repeat until a step says stop:

1. Read the issue's column:

   ```bash
   node "${CLAUDE_SKILL_DIR}/../../scripts/pipeline.js" column <n>
   ```

   It prints the column as JSON. It exits non-zero only for an issue that is not on the board: stop, with its message.

2. Act on the column:

   | Column | Action |
   | --- | --- |
   | **Plan** or **Build** | Start the builder, as below. |
   | **Review** | Start the `honeybees:reviewer` agent with the prompt `Issue: <n>`. |
   | **Backlog** or **Spec** | Stop: the story has no approved plan yet. The next step is `/honeybees:spec <n>` or `/honeybees:plan <n>`. |
   | **Done** | Stop: there is nothing left to do. |

   **The builder** runs on the model the plan names, with its pattern skills. Read both:

   ```bash
   node "${CLAUDE_SKILL_DIR}/../../scripts/pipeline.js" builder <n>
   ```

   Start the `honeybees:builder` agent with the Agent tool's `model` set to its `model` (`haiku` or `sonnet`; always `sonnet` for rework), and the prompt `Issue: <n>.`, followed by its `prompt` when that isn't null (`Issue: 12. Load first: python-patterns`).

   Wait for each agent to finish before you read the column again. Run one agent at a time.

3. Stop after the reviewer, whatever its verdict, and when a role ran but the issue didn't move on to the next column (from Plan or Build to Review). Every role runs at most once per `/honeybees:ship`, so a review with blocking findings never starts a rework loop by itself.

Don't do any of a role's work yourself, and don't run a role again when it stopped: a stop is for the developer to look at.

## Finish

Print the run's summary. The script reads what each role posted since the start time, with the column and the next step:

```bash
node "${CLAUDE_SKILL_DIR}/../../scripts/pipeline.js" summary <n> --since <start time> --markdown
```

Print its output exactly as it is, without adding to it, rewording it or putting it in a code block.

Unless the run ended in **Review** with an approval, add the report of the role that stopped the run below the summary, as it is, so the developer doesn't have to look it up. Its report says why it stopped and what the developer has to decide.

When the run stopped short of an approval, the summary also lists the commits that landed since a role last signed off (a build handover or an approval), so the developer sees where a failure may come from. That is the whole output: the summary, and the stopping role's report when there is one. Don't add anything before, between or after them, and don't look into the branch, the commits or the code yourself: what the developer needs from them is in the summary.
