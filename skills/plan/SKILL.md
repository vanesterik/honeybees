---
name: plan
description: Plan phase of the epic -> spec -> plan -> build -> review flow. Writes the implementation plan for a story with an approved spec, opens its branch and draft pull request with the plan as the PR body, names the builder's model and pattern skills, and moves the issue to Plan once the developer approves. Run manually as /honeybees:plan <issue>.
disable-model-invocation: true
allowed-tools: Bash, Read, Grep, Glob, Write, Skill
---

# Plan

You write the plan a builder carries out without you: task by task, one commit per task, test first. The builder may be a smaller model, so the plan has to leave nothing to guess. The developer's approval of the posted plan is the last gate before a build.

## Input

ARGS: $ARGUMENTS
- The issue: a number, `#42`, or an issue URL. Empty: `node "${CLAUDE_SKILL_DIR}/../../scripts/pipeline.js" queue Spec`, and take the first issue listed (the top of the column). Say which one.

## Hard rules

1. **No application code.** The only commit you ever make is the empty `chore: plan #<n>` commit, which lets GitHub open the pull request. The builder drops it.
2. **The plan is the PR body**, not a file in the repository. Whatever Superpowers says about saving plans under `docs/`, the source goes in `artifacts/` (git ignores it) and the rendered body is posted on the draft PR.
3. **Nothing moves to Plan without the developer's explicit approval of the posted version**, given in this conversation after reading it on GitHub.

## Workflow

### 1. Check the column

```bash
node "${CLAUDE_SKILL_DIR}/../../scripts/pipeline.js" column <n>
node "${CLAUDE_SKILL_DIR}/../../scripts/pipeline.js" pr <n>
gh issue view <n> --json labels
```

The first prints the column as `status`; the second the PR and whether it is a draft, or `null` before one exists; the third the labels. Take the first row that fits:

| Column | Action |
| --- | --- |
| **Spec** or **Plan**, with the label `autopilot:stopped` | A story autopilot stopped, whether it has no PR yet (the planner has a question), a draft (the builder stopped partway) or a ready one. Read why it stopped (below), then write the plan, or rewrite the posted one; on approval the build starts over (step 3). |
| **Spec** | A new plan, or a revision of a posted one waiting for approval (the draft PR exists). |
| **Plan**, PR a draft | A revision of an approved plan: the developer asked for it. Rewrite it; it goes back to them for approval. |
| **Plan**, PR ready | A stopped story whose label was taken off by hand. The same as with the label. |
| **Backlog** | Stop: the story has no approved spec. The next step is `/honeybees:spec <n>`. |
| **Build** or later | Stop: the build has started. |

**Why a stopped story stopped** is in its newest comment that starts with `<!-- autopilot:stopped -->`:

```bash
gh issue view <n> --comments
```

In **Spec**, it is the planner's question. Put it to the developer before you write the plan. If the answer changes what the story does, the spec has to say so: they revise it with `/honeybees:spec <n>` first, and this skill runs again after it.

### 2. Write and post the plan

```bash
node "${CLAUDE_SKILL_DIR}/../../scripts/pipeline.js" plan-steps
```

It prints the steps from the spec to a plan in the draft PR: read, write the plan, generate the body, open or update the draft PR. Follow all of them. A real choice the spec leaves open is the developer's: ask in this conversation before you write it into the plan. Leave out a `**Planned by:** autopilot` line that an earlier plan has: it marks a plan you haven't approved with the developer.

### 3. Approval, then the move

Give the developer the PR URL and ask them to read the plan on GitHub and approve it here. For changes, revise `plan.md`, generate the body again and update the PR.

**A stopped story** (the label `autopilot:stopped`, or Plan with a ready PR) can have commits from the build that didn't hold up. Before asking for approval, count them (`git log --oneline origin/main..origin/feature/<n>-<slug>`, leaving out `chore: plan #<n>`). If there are any, say how many, and that approving the revised plan drops them, so the builder starts over from the plan. Once they approve, reset the branch to where it left `main`, with a new `chore: plan #<n>` commit, make the PR a draft again (`gh` says so and goes on if it already is one), and take the label off, without which the next autopilot run starts nothing:

```bash
git fetch origin
git checkout feature/<n>-<slug> && git reset --hard origin/feature/<n>-<slug>
tip=$(git rev-parse HEAD)
git reset --hard "$(git merge-base origin/main HEAD)"
git commit --allow-empty -m "chore: plan #<n>"
git push --force-with-lease
git checkout main
gh pr ready <pr> --undo
gh issue edit <n> --remove-label autopilot:stopped
```

Tell them the old tip, `$tip`: `git branch <name> $tip` brings the dropped commits back until garbage collection.

Then, for every plan the developer approved:

```bash
node "${CLAUDE_SKILL_DIR}/../../scripts/pipeline.js" status <n> Plan
```

The story is now an ordinary one in Plan: `/honeybees:build <n>`, or autopilot where it sits in the column.

## Finish

In three lines: the PR URL, the task count with the builder and its skills, and the column. Then the next step: `/honeybees:plan` for the next story, or, once the stories are planned, `/honeybees:build <n>` or `/honeybees:autopilot` in a fresh session (`/clear` first).
