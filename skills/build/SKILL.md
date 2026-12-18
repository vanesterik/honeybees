---
name: build
description: Build phase of the epic -> spec -> plan -> build -> review flow. Runs the builder agent on one issue in a fresh context, on the model its plan names. Run manually as /honeybees:build <issue>.
disable-model-invocation: true
allowed-tools: Agent, Bash
---

# Build

Run the build role on one issue. The role itself is the `honeybees:builder` agent, which runs in a fresh context: nothing of this conversation reaches it, and GitHub is its only input. To run build and review one after the other, use `/honeybees:ship` instead.

ISSUE: $ARGUMENTS (a number, `#42`, an issue or PR URL, or empty)

1. With an issue, read how its plan wants the builder started: `node "${CLAUDE_SKILL_DIR}/../../scripts/pipeline.js" builder <n>`. Start the `honeybees:builder` agent with the Agent tool's `model` set to its `model`, and the prompt `Issue: <n>.` followed by its `prompt` when that isn't null. Without an issue, start it on its default model with the prompt `Issue: none given`. Wait for it to finish. Don't do any of its work yourself, before or after.
2. Show its report as it is.
3. Read the issue's column (the number from ISSUE, or from the report):

   ```bash
   node "${CLAUDE_SKILL_DIR}/../../scripts/pipeline.js" check <n> Review
   ```

   It prints the column as JSON, and exits non-zero when the issue is in another one. That is not an error here.

4. End with the next step for that column:

   | Column | Next step |
   | --- | --- |
   | **Review** | `/honeybees:review <n>`, or `/honeybees:ship <n>` to review it |
   | **Build** | The builder stopped; its report says why. |
   | Any other | The agent stopped before its work; its report says why. |
