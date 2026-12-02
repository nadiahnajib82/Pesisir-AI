# Ticket review process

Every ticket in [`docs/tickets/`](tickets/README.md) is delivered as **one pull request** and reviewed before it is merged. The automated reviewer is **Claude Sonnet 5.5**, run by [`.github/workflows/sonnet-review.yml`](../.github/workflows/sonnet-review.yml). It comments; it never approves or merges. A person does that.

## Flow

```text
Branch from main  →  build the ticket  →  open PR "[T-n] <ticket title>" with "Closes #n"
        →  Sonnet reviews automatically (and again on every new push)
        →  fix every Blocking finding, push  →  Sonnet re-reviews
        →  verdict "Ready for human review"  →  a person reviews, approves, merges
        →  issue #n closes automatically
```

1. **One ticket, one PR.** Branch name `t<n>-<short-name>` (e.g. `t1-foundations`). Large tickets (e.g. T-17) may be split into several PRs; each PR title still starts with `[T-n]` and says which part it covers.
2. **Open the PR** using the template. Title `[T-n] <ticket title>`, description includes `Closes #n`. Open it as a **draft** while work is in progress: drafts are not reviewed.
3. **Mark it ready for review.** Sonnet reviews within a few minutes and posts inline comments plus one summary comment.
4. **Fix Blocking findings** and push. Sonnet reviews again on each push. Suggestions are optional; reply to say whether you took them.
5. **Human review.** When the verdict is *Ready for human review*, a person reviews the PR, approves and merges. Sonnet's verdict is advice, not approval.
6. **Disagreeing with Sonnet** is fine: reply on the comment with the reason. The human reviewer decides.

## What Sonnet checks

### 1. The ticket
- Every acceptance criterion: **met**, **not met**, or **cannot tell from this PR**, with the file and line that shows it.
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
- CI passes (typecheck, lint, test, build).

## Summary comment format

Sonnet posts one summary per review, in this format:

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

## Setup (once)

1. **API key:** add an Anthropic API key as the repository secret `ANTHROPIC_API_KEY` (Settings → Secrets and variables → Actions → New repository secret). Never commit it.
2. **Claude GitHub App:** install it on the repository (https://github.com/apps/claude) so the reviewer can post comments.
3. **Branch protection on `main`** (recommended): require a pull request before merging, require the `Sonnet ticket review` check and CI to pass. If more than one person works on the repo, also require one approval. On a one-person repo leave approvals off, because GitHub does not let you approve your own PR.

## Cost

Each review is one Claude Sonnet 5.5 run billed to the API key. Pushing many small commits to a PR that's ready for review triggers a review each time; a newer push cancels the review still running. Keep a PR in draft until it is ready to avoid paying for reviews of unfinished work.
