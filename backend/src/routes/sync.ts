import { Router, Request, Response } from 'express';
import { mergeTasks, mergeSessions, applyRewards, getFullState, SyncPayload } from '../sync/merger';
import { fireAllPendingNotifications } from '../webhooks/n8n';

const router = Router();

// POST /api/sync — client pushes changes, gets back full merged state
router.post('/', async (req: Request, res: Response) => {
  const payload = req.body as SyncPayload;

  if (!payload.student_id || !payload.device_id) {
    return res.status(400).json({ error: 'student_id and device_id required' });
  }

  try {
    // 1. Merge incoming task changes (conflict resolution inside)
    if (payload.task_changes?.length) {
      mergeTasks(payload.task_changes);
    }

    // 2. Merge incoming session changes (append-only idempotent)
    if (payload.session_changes?.length) {
      mergeSessions(payload.session_changes);
    }

    // 3. Apply rewards for any newly completed, unrewarded sessions
    const studentState = applyRewards(payload.student_id);

    // 4. Fire n8n notifications for newly rewarded sessions
    await fireAllPendingNotifications(payload.student_id);

    // 5. Return full server state (client replaces its local state)
    const fullState = getFullState(payload.student_id);

    // server_time is the max logical clock across all tasks — clients advance their
    // own Lamport clock to this value so post-sync edits always beat pre-sync edits.
    const maxClock = fullState.tasks.reduce((m, t) => Math.max(m, t.logical_clock), 0);

    return res.json({
      ...fullState,
      server_time: maxClock,
    });
  } catch (err: any) {
    console.error('[sync] Error:', err);
    return res.status(500).json({ error: err.message });
  }
});

// GET /api/sync/state/:studentId — read current server state (for dev panel)
router.get('/state/:studentId', (req: Request, res: Response) => {
  const { studentId } = req.params;
  const state = getFullState(studentId);
  const maxClock = state.tasks.reduce((m, t) => Math.max(m, t.logical_clock), 0);
  return res.json({ ...state, server_time: maxClock });
});

export default router;
