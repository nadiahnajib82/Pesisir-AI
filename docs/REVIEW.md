# Ticket review process

Every ticket in [`docs/tickets/`](tickets/README.md) is delivered as **one pull request** and reviewed before it is merged. The reviewer is **Claude Sonnet**, run **locally** in Claude Code with the project's `/review-ticket` command. It reports findings; it never edits, approves or merges. A person does that.

| Piece | File |
|---|---|
| The command you run | [`.claude/skills/review-ticket/SKILL.md`](../.claude/skills/review-ticket/SKILL.md) |
| The Sonnet reviewer it hands the work to | [`.claude/agents/ticket-reviewer.md`](../.claude/agents/ticket-reviewer.md) (`model: sonnet`) |
| What it checks and how it reports | this file |

## Flow

```text
Branch from main as t<n>-<short-name>  →  build the ticket  →  commit
   →  run /review-ticket in Claude Code (Sonnet reviews locally)
   →  fix every Blocking finding, commit  →  run /review-ticket again
   →  verdict "Ready for human review"
   →  open the PR "[T-n] <ticket title>" with "Closes #n", optionally post the review with /review-ticket n post
   →  a person reviews, approves, merges  →  issue #n closes automatically
```

1. **One ticket, one branch, one PR.** Branch name `t<n>-<short-name>` (e.g. `t1-foundations`) so the command finds the ticket on its own. Large tickets (e.g. T-17) may be split into several PRs; each title still starts with `[T-n]`.
2. **Commit your work.** The review compares the committed branch with `origin/main`; uncommitted changes are not reviewed.
3. **Run the review** in the Claude Code tab of the desktop app (or the `claude` CLI), opened on the project folder:
   - `/review-ticket` — works out the ticket from the branch name or the PR
   - `/review-ticket 6` — review against ticket T-6
   - `/review-ticket 6 post` — also post the summary as a comment on the open PR
4. **Fix Blocking findings**, commit, and run the review again. Suggestions are optional; note in the PR whether you took them.
5. **Open the PR** with the template once the verdict is *Ready for human review*. Posting the final review on the PR (`post`) keeps a record for the human reviewer.
6. **Human review.** A person reviews, approves and merges. Sonnet's verdict is advice, not approval. Disagreeing with a finding is fine: say why in the PR; the human reviewer decides.

## What Sonnet checks

### 1. The ticket
- Every acceptance criterion: **met**, **not met**, or **cannot tell from these changes**, with the file and line that shows it.
- Nothing in the ticket's scope is missing; nothing outside it was added without saying why (scope creep).
- The "Depends on" tickets are already merged, or the PR says how it works without them.

### 2. Shared rules (from [`docs/tickets/README.md`](tickets/README.md))
- **Pure engines:** `lib/cvi`, `lib/ncvi`, `lib/suitability`, `lib/compliance`, `lib/checklist`, `lib/matrix`, `lib/assessment` import no database client, network call, clock or React.
- **Unknown stays unknown:** missing data or an unavailable layer never becomes `clear`, `meets`, `not_triggered`, a 0 multiplier or a 0% score.
- **Configuration over code:** no weight, band, threshold, class boundary or formula written in code. All of them come from versioned files in `data/`.
- **Translatable text:** user-facing text from engines is a `Msg` key, never an English string; UI text is in `messages/en.json` and `messages/ms.json`.
- **Demo labelling:** draft or demo inputs set `isDemo` and the demo banner still appears.
- **Verified vs draft:** no draft rule produces a definitive prohibition or a "Required" checklist item.
- **Next.js 16:** code follows `AGENTS.md` and the bundled Next.js docs, not older Next.js patterns.

### 3. Correctness and safety
- Bugs, unhandled errors, edge cases (empty inputs, zero denominators, invalid polygons).
- Secrets: no keys, tokens or connection strings in code, logs or client bundles.
- Public routes: input validated, size-limited, rate-limited (T-20).
- Database: migrations reversible; queries filter by the pinned dataset version.

### 4. Tests
- New logic has unit tests, including the failure and "unknown" paths.
- Numbers in the ticket (e.g. Demo Site A: DSI 56.7%, coverage 78.9%) are asserted in tests where the ticket asks for them.
- `npm test`, `npm run typecheck` and `npm run lint` pass locally (the reviewer may run them; CI runs them on the PR).

## Summary format

The reviewer returns one summary per review, in this format:

```markdown
## Sonnet review — [T-n] <ticket title>

**Acceptance criteria**
| Criterion | Status | Evidence |
|---|---|---|
| <criterion text> | ✅ Met / ❌ Not met / ❔ Cannot tell | `path/file.ts:42` |

**Shared rules:** ✅ all followed — or a list of the ones broken, with file and line

**Blocking findings** (must fix before merge)
1. <finding> — `path/file.ts:42`

**Suggestions** (optional)
1. <suggestion>

**Verdict:** ✅ Ready for human review — or — ❌ Changes needed (<n> blocking)
```

## Setup (once per person)

1. **Claude Code** — the desktop app's Code tab or the `claude` CLI, signed in to a Claude plan that includes Sonnet. Open it on your local clone of this repository; the command and reviewer load from `.claude/` automatically.
2. **GitHub CLI (`gh`)**, signed in — only needed to find the PR and for `post`.
3. **Branch protection on `main`** (recommended): require a pull request and CI before merging. If more than one person works on the repo, also require one approval. On a one-person repo leave approvals off, because GitHub does not let you approve your own PR.

No API key or GitHub App is needed: the review runs on your own Claude Code sign-in and uses your plan's usage.
