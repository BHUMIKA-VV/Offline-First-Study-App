import axios from 'axios';
import { getDb, saveDb } from '../db/schema';

const N8N_WEBHOOK_URL = process.env.N8N_WEBHOOK_URL || 'http://localhost:5678/webhook/focus-session-completed';

export interface SessionCompletedPayload {
  event_id: string;
  student_id: string;
  session_id: string;
  target_duration: number;
  focus_streak: number;
  coins_total: number;
  coins_earned: number;
  completed_at: number;
}

// Fire webhook exactly once per session (idempotent via notified flag).
export async function fireSessionCompleted(payload: SessionCompletedPayload): Promise<void> {
  const db = getDb();
  const session = db.sessions[payload.session_id];
  if (!session || session.notified) return;

  // Mark first to prevent double-fire on concurrent syncs
  session.notified = true;
  saveDb();

  try {
    await axios.post(N8N_WEBHOOK_URL, payload, { timeout: 5000 });
    console.log(`[webhook] Fired for ${payload.session_id}`);
  } catch (err: any) {
    // Revert so it can be retried next sync
    session.notified = false;
    saveDb();
    console.error(`[webhook] Failed for ${payload.session_id}:`, err.message);
  }
}

export async function fireAllPendingNotifications(studentId: string): Promise<void> {
  const db = getDb();
  const student = db.students[studentId];
  if (!student) return;

  const pending = Object.values(db.sessions).filter(
    s => s.student_id === studentId && s.status === 'completed' && s.rewarded && !s.notified
  );

  for (const session of pending) {
    await fireSessionCompleted({
      event_id: session.id,
      student_id: studentId,
      session_id: session.id,
      target_duration: session.target_duration,
      focus_streak: student.focus_streak,
      coins_total: student.coins,
      coins_earned: session.target_duration * 2,
      completed_at: session.completed_at ?? Date.now(),
    });
  }
}
