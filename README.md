# Alcovia — Offline-First Study App

Full-stack TypeScript implementation of an offline-first study app with focus sessions, syllabus progress, cross-device sync, and n8n automation.

## Stack

| Layer | Tech |
|-------|------|
| Frontend | React Native (Expo), expo-router, Zustand |
| Backend | Express + TypeScript |
| Automation | n8n (self-hosted or cloud) |
| Storage | AsyncStorage / localStorage (client), JSON file (server) |

---

## Running the project

### 1. Backend

```bash
cd backend
npm install
npm run dev
# → http://localhost:3001
```

### 2. Mobile App

```bash
cd mobile
npm install
npm run web
# → http://localhost:8081
```

**Two-device simulation (two browser tabs):**

- Device A: `http://localhost:8081?client=A` (or just `http://localhost:8081`)
- Device B: `http://localhost:8081?client=B`

Each tab uses a separate `AsyncStorage` namespace, so they behave as independent devices.

> **Note for web storage isolation:** Both tabs run in the same browser process and share `localStorage`. The `?client=B` param sets a namespace prefix (`alcovia:device_B:*`) so all keys are distinct. For full isolation without any shared storage, use separate browser profiles or an incognito tab for Device B.

### 3. n8n Automation

**Option A: Self-hosted (recommended)**
```bash
npx n8n
# → http://localhost:5678
```

1. In n8n UI → Import workflow → select `n8n-workflow.json`
2. Activate the workflow
3. The webhook URL will be `http://localhost:5678/webhook/focus-session-completed`
4. Set env var: `N8N_WEBHOOK_URL=http://localhost:5678/webhook/focus-session-completed` when starting backend

**Option B: n8n Cloud**
1. Create account at cloud.n8n.io
2. Import `n8n-workflow.json`
3. Copy the production webhook URL from the Webhook Trigger node
4. `N8N_WEBHOOK_URL=<your-url> npm run dev` in backend

The workflow sends notifications to the mock sink at `POST /api/notify` (no real WhatsApp needed).

---

## Architecture

```
┌─────────────────┐    ┌─────────────────┐
│   Device A      │    │   Device B      │
│  (Tab ?client=A)│    │  (Tab ?client=B)│
│                 │    │                 │
│  AsyncStorage   │    │  AsyncStorage   │
│  (namespaced)   │    │  (namespaced)   │
└────────┬────────┘    └────────┬────────┘
         │  POST /api/sync       │
         └──────────┬────────────┘
                    ▼
          ┌─────────────────┐
          │  Express Backend│
          │  JSON file DB   │
          └────────┬────────┘
                   │  POST webhook
                   ▼
          ┌─────────────────┐
          │    n8n          │
          │  (dedup+notify) │
          └────────┬────────┘
                   │  POST /api/notify
                   ▼
          ┌─────────────────┐
          │  Mock Sink      │
          │  (visible in    │
          │   Dev Panel)    │
          └─────────────────┘
```

---

## Demonstrating the scenarios

### Scenario 1: Offline focus session, cross-device

1. Open **Device A** (`?client=A`) and **Device B** (`?client=B`) in separate tabs
2. In Dev Panel on both, toggle **Online → OFF**
3. On Device A: Dev Panel → "Start 5m focus session" → "Complete active session"
4. On Device B: Dev Panel → "Start 5m focus session" → "Complete active session"
5. Toggle both back **Online**
6. Both sync — observe server state shows 2 completed sessions, streak/coins correct, and exactly **one** n8n notification per session

### Scenario 2: Conflicting task edits

1. Both devices offline
2. Device A: Syllabus → mark `task_01` → **Done**
3. Device B: Dev Panel → "Mark task_01 → not_started"
4. Both go online → sync
5. Resolution: higher **logical clock** wins; if tied, `done > in_progress > not_started`
6. Both devices end up on the same status

### Scenario 3: Edit on one device, delete on other

1. Both offline
2. Device A: Dev Panel → "Mark task_03 → done" (increments logical_clock)
3. Device B: Dev Panel → "Delete task_03" (increments logical_clock)
4. Reconnect → sync
5. The higher logical_clock wins (deletion with higher clock removes the task; edit with higher clock keeps it)

### Scenario 4: Idempotent rewards / notifications

1. Complete a focus session on Device A while offline
2. Go online → sync fires
3. Manually sync again (Dev Panel → Sync Now)
4. Notification count stays at 1 (server's `notified` flag prevents double-fire; n8n's static data dedup prevents double notification even if webhook is replayed)

---

## API Endpoints

| Method | Path | Description |
|--------|------|-------------|
| POST | `/api/sync` | Push local changes, get full merged state |
| GET | `/api/sync/state/:studentId` | Read current server state |
| POST | `/api/notify` | Mock notification sink (called by n8n) |
| GET | `/api/notify` | View received notifications |
| GET | `/health` | Health check |

---

## What I left out / next steps

- **Real WhatsApp delivery** — the n8n workflow calls the mock sink; swapping in AiSensy/Twilio is a 1-node change
- **Auth** — single hardcoded `student_001`; production would add JWT
- **Efficient delta sync** — currently sends full pending queue; could use server cursor/watermark to send only diffs
- **3+ device convergence** — works conceptually (same merge logic), but not tested with 3 simultaneous clients
- **Mid-session crash recovery** — `in_progress` sessions are restored from local storage on reload, but wall-clock elapsed time is recalculated from `started_at_wall`; a very long background sleep could mis-trigger the app-switch abandonment
- **Conflict UI** — ties resolved automatically; could surface a modal asking the user to pick
