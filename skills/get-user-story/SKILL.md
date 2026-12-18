---
name: get-user-story
description: Retrieve a GitHub issue as a testable user story - its spec and numbered acceptance criteria (AC1, AC2, ...), plus branch, commit and linked PR. Use when a skill or the user refers to an issue or ticket by number, URL, or "this branch".
allowed-tools: Bash
---

# Get User Story

Fetch the user story for an issue in the format the role skills expect.

## Input

ISSUE: $ARGUMENTS (an issue number, `#42`, an issue or PR URL, or empty for "the issue of the current branch")

## Steps

1. Run:

   ```bash
   node "${CLAUDE_SKILL_DIR}/../../scripts/pipeline.js" story $ARGUMENTS
   ```

   This returns JSON with `number`, `title`, `url`, `body`, `spec` (the issue body when it carries `<!-- role:spec v<n> -->`; for an older issue its latest `role:design` comment), `specVersion`, `criteria`, `criteriaSource`, `branch`, `commit` and `pr`.

2. If the command cannot determine the issue, ask the user which issue they mean. Do not guess. (The role skills pick an issue from their own board column before they call this skill.)

   If it reports a missing `.claude/pipeline.json`, the project is not set up yet: point the user to `/honeybees:init`.

3. Check the criteria:
   - `criteriaSource: "spec"` or `"design-comment"` (an older issue): use them as they are.
   - `criteriaSource: "issue-body"`: use them, but say the issue has no spec.
   - `criteria` is empty: stop and report that the issue has no numbered acceptance criteria. The fix belongs in `/honeybees:spec`. Do not invent criteria from the description, because every role after the spec would then work from its own interpretation instead of what was agreed.

## Output

Return the story as:

```
USER STORY #<number>: <title>
URL: <url>
Branch: <branch> @ <commit>    PR: <pr.url or "none">

Acceptance criteria (<criteriaSource>, spec v<specVersion>):
- AC1: ...
- AC2: ...

Context:
<the spec>
```

Keep the criterion IDs exactly as written. Every later step refers to them.
