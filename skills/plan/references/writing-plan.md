# Writing a story's plan

The steps from an approved spec to a plan in a draft pull request, shared by `/honeybees:plan` and the `honeybees:planner` agent. Printed by `pipeline.js plan-steps`, which fills in the plugin's path.

## 1. Read

```bash
mkdir -p artifacts/<n>-<slug>
node "<plugin>/scripts/pipeline.js" story <n> > artifacts/<n>-<slug>/story.json
node "<plugin>/scripts/pipeline.js" spec <n> > artifacts/<n>-<slug>/spec.md
```

Read the spec, the project's `CLAUDE.md`, and the code the change touches.

**Plan on top of the stories ahead of this one.** Stories in Plan and Build are built before this one, and the `main` you read doesn't have their changes yet. Read their plans, `node "<plugin>/scripts/pipeline.js" plan <m>` for each issue that `queue Build` and `queue Plan` list above this one, and plan against what they will add, naming the files and interfaces they create.

## 2. Write the plan

Use `superpowers:writing-plans` on `artifacts/<n>-<slug>/spec.md`, with these changes:

- Write the source to `artifacts/<n>-<slug>/plan.md`, not under `docs/`, and don't commit it.
- Each task has a `## Task <k>: <name>` heading, a `**Files:**` list (`- Create: \`path\``, `- Modify: \`path\``, `- Test: \`path\``), the unit tests it adds, and the criteria it serves (`AC2`). Each task ends in one commit.
- In the header, where the skill names the execution skill, write `Carried out by the honeybees builder.` Skip its execution handoff.
- An `AC<n>` is a criterion of this spec. Write another story's with its issue (`#15 AC7`).
- A real choice the spec leaves open is the developer's. What you do when you meet one is in the instructions that sent you here.

Add two lines to the header, above the first task:

- `**Builder:** haiku` or `**Builder:** sonnet`. Haiku when the plan has at most 4 tasks over at most 6 files, adds no dependency, schema or migration, and every task has its exact test cases and code. Otherwise sonnet. Rework always runs on sonnet.
- `**Skills:** <names>`: the pattern skills in your skill list that match the languages and frameworks the plan touches (such as `python-patterns`, `pytorch-patterns`, `frontend-patterns`, `react-patterns`), comma-separated, or `none`. The builder must load each one before its first task, and the reviewer loads them too.

## 3. Generate the body

```bash
node "<plugin>/skills/plan/references/generate-plan.js" artifacts/<n>-<slug>/plan.md
```

It writes `artifacts/<n>-<slug>/plan-body.md`: one header line (spec version, builder, skills, task count, `Closes #<n>`), a task index, and the approach and each task folded. It refuses a criterion the spec doesn't have, a missing Builder or Skills line, haiku for a plan over its size, a skill that isn't installed, and a body over GitHub's limit. Fix `plan.md`, not `plan-body.md`.

## 4. Open or update the draft PR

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
