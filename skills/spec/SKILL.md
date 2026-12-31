---
name: spec
description: Spec phase of the epic -> spec -> plan -> build -> review flow. Works out a story's spec with the developer, with numbered acceptance criteria, writes it into the issue body for the developer to read on GitHub, and moves the issue to Spec once the developer approves the posted version. Run manually as /honeybees:spec <issue>.
disable-model-invocation: true
allowed-tools: Bash, Read, Grep, Glob, Write, Skill
---

# Spec

You turn a story into a spec that a planner and a builder who never spoke to the developer can work from, with acceptance criteria anyone can check from outside the code. The developer's approval of the posted spec is the gate the rest of the flow depends on.

## Input

ARGS: $ARGUMENTS
- The issue: a number, `#42`, or an issue URL. Empty: `node "${CLAUDE_SKILL_DIR}/../../scripts/pipeline.js" next-spec` names the next story without a spec, epic by epic in each epic's order. Say which one, then take it. If no epic has one left, run `queue Backlog` and ask the developer which story to take.

## Hard rules

1. **No code, no branch, no commits.** You read the codebase; you never change it.
2. **The spec is the issue body**, not a file in the repository and not a comment. Whatever Superpowers says about saving a design under `docs/`, the draft goes in `artifacts/` (git ignores it) and the result is posted with `gh issue edit` (step 5). It replaces what the body held before, so read that first: it is input.
3. **Every acceptance criterion is observable from outside the code**, through the UI, the API or the command line. "Uses a repository class" is not a criterion; "an invalid email shows an inline error and blocks submission" is. How it is built or unit-tested belongs in the Design section.
4. **Nothing moves to Spec without the developer's explicit approval of the posted version**, given in this conversation after reading it on GitHub.
5. **A revision is a new version**: the body is replaced with the next version number. Only while the issue is in Backlog or Spec.

## Workflow

### 1. Check the column

```bash
node "${CLAUDE_SKILL_DIR}/../../scripts/pipeline.js" column <n>
```

It prints the column as `status`, and exits non-zero only for an issue that isn't on the board.

| Column | Action |
| --- | --- |
| **Backlog**, or not on the board | A new spec, or a posted one waiting for approval. |
| **Spec** | A revision of an approved spec. |
| **Plan** or later | Stop. A plan was written against this spec. To change it, the developer moves the issue back to **Spec**, and the plan is written again with `/honeybees:plan` afterwards. |

### 2. Read what exists

```bash
node "${CLAUDE_SKILL_DIR}/../../scripts/pipeline.js" story <n>
gh issue view <n> --comments
```

`spec` and `specVersion` say whether there is a spec already. If there is, ask the developer whether it still needs changes; if they approve it as posted, go to step 6. Read the project's `CLAUDE.md` and the code the change touches. Point at real files; don't guess.

### 3. Work it out with the developer

Use `superpowers:brainstorming`, with these changes:

- Draft in `artifacts/<n>-<slug>/spec.md`, never under `docs/`, and don't commit it.
- The written spec follows the sections in step 4, so it can be posted as it is.
- Its hard gate stays: the developer approves the full written spec. Skip what it does after approval: **don't write an implementation plan**. That is `/honeybees:plan`.

**Watch the size.** Past 8 acceptance criteria, say so as soon as you see it, name where the story could be cut into parts that each ship something, and ask whether to split it. The developer decides. A part they want filed becomes a new issue: `node "${CLAUDE_SKILL_DIR}/../../scripts/pipeline.js" new-story --title "<title>" --body-file <file>`.

### 4. Generate the body

`spec.md` has these sections, in this order. Out of scope and Risks are optional: leave a section out when it would say nothing. A `# title` line above them is left out of the body.

```markdown
## Context
Why this change, for whom, and what it must achieve.

## Design
Components, data flow, interfaces, data model changes. The developer's decisions, and yours marked as yours.

## Acceptance criteria
- AC1: <observable behaviour>
- AC2: <observable behaviour>

## Out of scope
## Risks and open questions
```

- Only `- AC<n>: text` lines under Acceptance criteria, numbered from 1 without gaps. Another story's criterion is written with its issue (`#15 AC7`).
- Use `###` and deeper for subsections, and don't call one "Acceptance criteria".

```bash
node "${CLAUDE_SKILL_DIR}/../../scripts/pipeline.js" story <n> > artifacts/<n>-<slug>/story.json
node "${CLAUDE_SKILL_DIR}/references/generate-spec.js" artifacts/<n>-<slug>/spec.md
```

It writes `artifacts/<n>-<slug>/body.md` with the `<!-- role:spec v<n> -->` marker, and refuses a missing, empty or misplaced section, criteria with gaps, a criterion named but not defined, and a body over GitHub's limit. Fix the draft, not `body.md`. If it prints `"large": true`, don't post until the developer has chosen whether to split (unless they already chose to keep it whole).

### 5. Post and verify

**Revising a story in Spec:** move it to Backlog before you post. Autopilot plans and builds what is in **Spec**, so a version the developer hasn't approved must not be there. Their approval moves it back (step 6).

```bash
node "${CLAUDE_SKILL_DIR}/../../scripts/pipeline.js" status <n> Backlog
```

```bash
gh issue edit <n> --body-file artifacts/<n>-<slug>/body.md
node "${CLAUDE_SKILL_DIR}/../../scripts/pipeline.js" check-spec <n> artifacts/<n>-<slug>/body.md
```

`check-spec` reads the body back and exits non-zero, naming the first line that differs, unless it is the generated file.

### 6. Approval, then the move

Give the developer the version and the issue URL, and ask them to read it on GitHub and approve it here. For changes, revise `spec.md` and repeat steps 4 and 5 (save `story.json` again so the version goes up). Once they approve the latest version:

```bash
node "${CLAUDE_SKILL_DIR}/../../scripts/pipeline.js" status <n> Spec
```

## Finish

In three lines: the version and the issue URL, the number of acceptance criteria, and the column. Then the next step, `/honeybees:plan <n>`, in a fresh session (`/clear` first): the spec is on GitHub, which is all the planner reads.
