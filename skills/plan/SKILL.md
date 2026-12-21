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
| **Spec** or **Plan**, with the label `autopilot:stopped` | A story autopilot stopped, whether its PR is a draft (the builder stopped partway) or ready. Rewrite the plan; on approval the build starts over (step 6). |
| **Spec** | A new plan, or a revision of a posted one waiting for approval (the draft PR exists). |
| **Plan**, PR a draft | A revision of an approved plan: the developer asked for it. Rewrite it; it goes back to them for approval. |
| **Plan**, PR ready | A stopped story whose label was taken off by hand. The same as with the label. |
| **Backlog** | Stop: the story has no approved spec. The next step is `/honeybees:spec <n>`. |
| **Build** or later | Stop: the build has started. |

### 2. Read

```bash
mkdir -p artifacts/<n>-<slug>
node "${CLAUDE_SKILL_DIR}/../../scripts/pipeline.js" story <n> > artifacts/<n>-<slug>/story.json
node "${CLAUDE_SKILL_DIR}/../../scripts/pipeline.js" spec <n> > artifacts/<n>-<slug>/spec.md
```

Read the spec, the project's `CLAUDE.md`, and the code the change touches.

**Plan on top of the stories ahead of this one.** Stories in Plan and Build are built before this one, and the `main` you read doesn't have their changes yet. Read their plans, `node "${CLAUDE_SKILL_DIR}/../../scripts/pipeline.js" plan <m>` for each issue that `queue Build` and `queue Plan` list above this one, and plan against what they will add, naming the files and interfaces they create.

### 3. Write the plan

Use `superpowers:writing-plans` on `artifacts/<n>-<slug>/spec.md`, with these changes:

- Write the source to `artifacts/<n>-<slug>/plan.md`, not under `docs/`, and don't commit it.
- Each task has a `## Task <k>: <name>` heading, a `**Files:**` list (`- Create: \`path\``, `- Modify: \`path\``, `- Test: \`path\``), the unit tests it adds, and the criteria it serves (`AC2`). Each task ends in one commit.
- In the header, where the skill names the execution skill, write `Carried out by the honeybees builder.` Skip its execution handoff.
- An `AC<n>` is a criterion of this spec. Write another story's with its issue (`#15 AC7`).
- A real choice the spec leaves open is the developer's: ask in this conversation before you write it into the plan.

Add two lines to the header, above the first task:

- `**Builder:** haiku` or `**Builder:** sonnet`. Haiku when the plan has at most 4 tasks over at most 6 files, adds no dependency, schema or migration, and every task has its exact test cases and code. Otherwise sonnet. Rework always runs on sonnet.
- `**Skills:** <names>`: the pattern skills in your skill list that match the languages and frameworks the plan touches (such as `python-patterns`, `pytorch-patterns`, `frontend-patterns`, `react-patterns`), comma-separated, or `none`. The builder must load each one before its first task, and the reviewer loads them too.

### 4. Generate the body

```bash
node "${CLAUDE_SKILL_DIR}/references/generate-plan.js" artifacts/<n>-<slug>/plan.md
```

It writes `artifacts/<n>-<slug>/plan-body.md`: one header line (spec version, builder, skills, task count, `Closes #<n>`), a task index, and the approach and each task folded. It refuses a criterion the spec doesn't have, a missing Builder or Skills line, haiku for a plan over its size, a skill that isn't installed, and a body over GitHub's limit. Fix `plan.md`, not `plan-body.md`.

### 5. Open or update the draft PR

A new plan:

```bash
git checkout main && git pull --ff-only
git checkout -b feature/<n>-<slug>
git commit --allow-empty -m "chore: plan #<n>"
git push -u origin feature/<n>-<slug>
gh pr create --draft --title "<issue title>" --body-file artifacts/<n>-<slug>/plan-body.md
git checkout main
```

A revision: `gh pr edit <pr> --body-file artifacts/<n>-<slug>/plan-body.md`.

### 6. Approval, then the move

Give the developer the PR URL and ask them to read the plan on GitHub and approve it here. For changes, revise `plan.md` and repeat steps 4 and 5.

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
