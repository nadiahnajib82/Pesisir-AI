---
name: review-ticket
description: Review a PesisirAI ticket's work with the Sonnet ticket-reviewer before merging. Use when the user asks to review a ticket, branch or pull request, or types /review-ticket.
argument-hint: "[ticket number] [post]"
---

Run the local Sonnet review for one ticket, as described in `docs/REVIEW.md`.

## 1. Work out which ticket
In this order, use the first that gives a number `n`:
1. A number in the arguments (`/review-ticket 6`).
2. The current branch name, if it starts with `t<n>-` (e.g. `t6-geo`): `git branch --show-current`.
3. The open PR for this branch: `gh pr view --json title,body,number` — the `[T-n]` title prefix or `Closes #n` in the body.

If none gives a number, ask the user which ticket. Then find the ticket file with `ls docs/tickets/T-<n padded to 2 digits>-*.md`. If it doesn't exist, say so and stop.

## 2. Make sure there is something to review
- Run `git fetch origin main --quiet`.
- If `git diff origin/main...HEAD --stat` is empty, tell the user there are no changes on this branch compared with `main` and stop.
- If there are uncommitted changes (`git status --porcelain`), tell the user they will not be reviewed unless committed, and continue with the committed work.

## 3. Run the reviewer
Delegate to the `ticket-reviewer` subagent (it runs on Sonnet). Give it:
- the ticket number and ticket file path
- the base: `origin/main`
- the PR number, if there is one

Do not review the code yourself; the review is the subagent's.

## 4. Show the result
Show the subagent's summary to the user unchanged.

## 5. Post it to the PR (only if asked)
Only if the arguments include `post` (`/review-ticket 6 post`) **and** an open PR exists for this branch:
- Write the summary to a temporary file and run `gh pr comment <PR number> --body-file <file>`.
- Tell the user the comment was posted, with the PR link.

Without `post`, do not post anything to GitHub; remind the user they can rerun with `post` to put the summary on the PR.

Never approve, merge, push or edit files as part of this skill.
