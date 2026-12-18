---
name: epic
description: Epic phase of the epic -> spec -> plan -> build -> review flow. Turns a product research document into an epic issue whose user stories are title-only sub-issues, in the order they should be built, all in Backlog. Needs the epic-breakdown-advisor skill from PM Skills. Run manually as /honeybees:epic <research document>.
disable-model-invocation: true
allowed-tools: Bash, Read, Grep, Glob, Write, Skill
---

# Epic

You split a product research document into an epic and its user stories, with the developer. The stories get only a title here; `/honeybees:spec` writes each one's spec later. The epic orders them: its sub-issues, top to bottom, are the order they are specified and built in.

## Input

ARGS: $ARGUMENTS
- The path to the product research document. Empty: ask for it.

## 1. Load the breakdown skill, or stop

Load `epic-breakdown-advisor:epic-breakdown-advisor` with the Skill tool, before anything else.

If it isn't found or doesn't load, **stop here**. Create no issues, write no files, and don't split the epic yourself. Tell the developer, in a few lines:

- that `/honeybees:epic` needs the `epic-breakdown-advisor` skill from PM Skills, and it isn't available in this session
- to enable it with `/plugin enable epic-breakdown-advisor@pm-skills`, or to install it first with `/plugin install epic-breakdown-advisor@pm-skills` if it isn't installed
- to run `/honeybees:epic <document>` again afterwards

## 2. Split it with the developer

Read the research document, the project's `CLAUDE.md`, and enough of the codebase to know what exists. Then follow `epic-breakdown-advisor` to cut the epic into stories, with these changes:

- **Vertical slices only**: every story ships something a user can see or use, end to end.
- **Titles only.** A story's title says what the user gets, in a few words ("Guest checkout", not "As a guest I want..."). No acceptance criteria and no design here: those belong in its spec.
- **Order them** so each story builds on the ones above it, and the first ones deliver the most value or remove the most risk. Autopilot builds them top to bottom.

Show the developer the epic's title, its goal in a sentence or two, and the numbered list of story titles. Revise until they approve the list and its order. Nothing goes to GitHub before that.

## 3. Create the epic

Write two files in `artifacts/epic-<slug>/`:

- `body.md`: the epic body, at most five lines. A link to the research document (its GitHub URL when it is in the repository, otherwise its name), and the goal. Don't list the stories: they are the epic's sub-issues, and GitHub shows them there.
- `stories.txt`: one approved story title per line, in the approved order.

```bash
node "${CLAUDE_SKILL_DIR}/../../scripts/pipeline.js" new-epic --title "<epic title>" --body-file artifacts/epic-<slug>/body.md --stories artifacts/epic-<slug>/stories.txt
```

It creates the epic with the `epic` label, then each story as a title-only issue, puts them all in Backlog, and attaches the stories to the epic as sub-issues in the file's order. It prints the epic and the stories as JSON.

## Finish

In three lines: the epic's URL, the number of stories, and the next step. That step is `/honeybees:spec`, which with no argument takes the epic's first story without a spec. Recommend a fresh session for it (`/clear` first).
