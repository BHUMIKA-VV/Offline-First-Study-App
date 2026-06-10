# DECISIONS.md — Alcovia Sync Design

## Data model

### Tasks (mutable, convergent)

Each task carries a **Lamport logical clock** (`logical_clock: integer`) and a `device_id`. The clock is:
- Incremented locally on every write (`nextClock()` in `localDb.ts`)
- Advanced on sync to `max(local, server_time)` where `server_time` is the maximum `logical_clock` value across all tasks currently stored on the server — a true logical counter, not a wall-clock timestamp

This gives a partial causal order across devices without requiring wall-clock agreement.

**Schema (both client and server)**:
```
tasks { id, student_id, chapter_id, subject_id, title, status, deleted, logical_clock, device_id, updated_at }
```

### Focus sessions (append-only)

Sessions are identified by a UUID generated at creation time on the device. Once a session reaches a terminal state (`completed` or `abandoned`) it is **never mutated**. The server uses two idempotency flags:

- `rewarded: 0/1` — coins and streak applied exactly once
- `notified: 0/1` — n8n webhook fired exactly once

Because sessions are immutable after terminal state, re-syncing the same session payload is a no-op (server sees `id` already exists and skips insertion).

---

## Conflict resolution strategy

### Task status conflicts

**Rule:** Higher `logical_clock` wins. On a tie (same clock from two devices), a deterministic rank settles it:

```
done (3) > in_progress (2) > not_started (1)
```

Deletion (tombstone, `deleted=1`) beats any status with rank 4.

**Why not wall-clock "last write wins"?**
Device clocks diverge. A phone that was offline for an hour has a clock that appears "behind" the server but its edits are semantically newer. Lamport clocks capture causal order: a write that happens after a sync has a strictly higher clock than anything the device had seen before.

**Edit vs delete conflict:**
If Device A marks a task `done` (clock=5) and Device B deletes it (clock=4), the edit wins because its clock is higher — semantically, the delete is stale. If B deletes with clock=6, the deletion wins. The user's most-recent-in-causal-order action is respected.

**Why two devices always end up identical:**
The server is the single source of truth after sync. After both devices sync, they each receive the full merged server state and replace their local copies. Because the merge function is deterministic (same inputs → same output), and both devices send all their pending changes to the same server, the server reaches one canonical state that both devices then adopt.

### Focus session conflicts

Sessions are **append-only**. Two devices completing sessions offline each create distinct UUIDs — there is no conflict. The server records both, applies rewards for both (once each), and fires one notification per session.

The only "conflict" would be the same UUID appearing twice (a sync replay). The server's `INSERT OR IGNORE`-equivalent (check-existing-and-skip) handles this idempotently.

---

## Idempotency

### Backend

| Guard | Location | Mechanism |
|-------|----------|-----------|
| Session already exists | `merger.ts:mergeSessions` | `if (!db.sessions[session.id])` — skip insertion if ID present |
| Rewards already applied | `merger.ts:applyRewards` | Filter on `!s.rewarded`; set `s.rewarded = true` before saving |
| Notification already fired | `webhooks/n8n.ts:fireSessionCompleted` | Check `session.notified`; set to `true` then `saveDb()` before the async `axios.post` |

The `notified` guard works correctly under Node.js's single-threaded event loop: the check-and-set (`session.notified = true; saveDb()`) runs synchronously before the first `await`, so a second concurrent request entering the same function will observe `notified === true` and return early. If the HTTP call to n8n fails, the flag is reverted so the next sync attempt retries.

### n8n workflow

The workflow's **Dedup Check** node uses `$getWorkflowStaticData('global')` — a key-value store that persists across executions in the same workflow instance. On receipt of a webhook, it:

1. Reads `processedSessions[event_id]`
2. If present → returns `{ duplicate: true }` → downstream `If Not Duplicate` node routes to a no-op response
3. If absent → writes `processedSessions[event_id] = { processed_at }` → continues to notification

The `event_id` is the session UUID — stable, generated once on the device, never reused. Even if the backend replays the webhook (e.g. after a delivery failure retry), the same `event_id` hits the dedup check and is silently dropped.

**Why this is safe under concurrent replays:** n8n executes workflow instances serially per webhook (one execution per request). Static data writes are synchronous within an execution. So two concurrent webhook calls will serialize — the second one will see the already-written key and skip.

---

## Tradeoff: full-state sync vs. delta sync

**What I did:** On each sync, the client sends all locally-pending (unsynced) changes, and the server responds with the **full current state** (all tasks, all sessions, student object). The client replaces its local storage wholesale.

**Why:** Simple to implement correctly. No cursor management, no "what did I already send?" state, no version vectors on the server side. For a student with ~20 tasks and ~50 sessions, the payload is a few KB — well within budget.

**The tradeoff:** As history grows (months of sessions), the sync payload grows. At 1,000 sessions × ~200 bytes ≈ 200 KB per sync, which is still acceptable on mobile but not ideal. 

**What I'd do next:** Add a server-side cursor (`synced_after: timestamp`) so the client only receives records newer than its last successful sync. The client sends its `lastSyncAt` and the server returns only deltas. This keeps the payload small regardless of history depth, at the cost of cursor tracking and handling the "never synced" bootstrap case.
