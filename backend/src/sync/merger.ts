import { getDb, saveDb, DbTask, DbFocusSession } from '../db/schema';

export interface TaskChange {
  id: string;
  student_id: string;
  chapter_id: string;
  subject_id: string;
  title: string;
  status: 'not_started' | 'in_progress' | 'done';
  deleted: boolean;
  logical_clock: number;
  device_id: string;
  updated_at: number;
}

export interface FocusSessionChange {
  id: string;
  student_id: string;
  device_id: string;
  target_duration: number;
  started_at_logical: number;
  started_at_wall: number;
  completed_at?: number;
  status: 'in_progress' | 'completed' | 'abandoned';
  abandon_reason?: 'give_up' | 'app_switch';
}

export interface SyncPayload {
  device_id: string;
  student_id: string;
  task_changes: TaskChange[];
  session_changes: FocusSessionChange[];
  client_time: number;
}

export interface StudentState {
  id: string;
  coins: number;
  focus_streak: number;
  last_focus_date: string | null;
  today_focus_minutes: number;
}

// Task conflict resolution:
// Higher logical_clock wins. On tie: done(3) > in_progress(2) > not_started(1). Deletion rank=4.
export function mergeTasks(incoming: TaskChange[]): void {
  const db = getDb();
  let changed = false;

  for (const change of incoming) {
    const existing = db.tasks[change.id];

    if (!existing) {
      db.tasks[change.id] = {
        id: change.id,
        student_id: change.student_id,
        chapter_id: change.chapter_id,
        subject_id: change.subject_id,
        title: change.title,
        status: change.status,
        deleted: change.deleted,
        logical_clock: change.logical_clock,
        device_id: change.device_id,
        updated_at: change.updated_at,
      };
      changed = true;
      continue;
    }

    const existingClock = existing.logical_clock;
    const incomingClock = change.logical_clock;

    if (incomingClock > existingClock) {
      db.tasks[change.id] = { ...existing, ...change };
      changed = true;
    } else if (incomingClock === existingClock && change.device_id !== existing.device_id) {
      // Tie-break by status rank
      const rank: Record<string, number> = { done: 3, in_progress: 2, not_started: 1 };
      const inRank  = change.deleted   ? 4 : (rank[change.status]   ?? 0);
      const exRank  = existing.deleted ? 4 : (rank[existing.status] ?? 0);
      if (inRank > exRank) {
        db.tasks[change.id] = { ...existing, ...change };
        changed = true;
      }
    }
    // else incoming is stale — skip
  }

  if (changed) saveDb();
}

// Focus sessions are append-only and immutable once terminal.
export function mergeSessions(incoming: FocusSessionChange[]): void {
  const db = getDb();
  let changed = false;

  for (const session of incoming) {
    if (!db.sessions[session.id]) {
      db.sessions[session.id] = {
        ...session,
        rewarded: false,
        notified: false,
        created_at: Date.now(),
      };
      changed = true;
    }
    // Already exists: idempotent no-op
  }

  if (changed) saveDb();
}

// Apply rewards for newly completed sessions (idempotent via rewarded flag).
export function applyRewards(studentId: string): StudentState {
  const db = getDb();
  const today = new Date().toISOString().slice(0, 10);

  if (!db.students[studentId]) {
    db.students[studentId] = {
      id: studentId, coins: 0, focus_streak: 0, last_focus_date: null,
      today_focus_minutes: 0, last_today_date: today, updated_at: Date.now(),
    };
  }

  const student = db.students[studentId];

  // Reset today minutes if date rolled over
  if (student.last_today_date !== today) {
    student.today_focus_minutes = 0;
    student.last_today_date = today;
  }

  const unrewarded = Object.values(db.sessions)
    .filter(s => s.student_id === studentId && s.status === 'completed' && !s.rewarded)
    .sort((a, b) => a.started_at_wall - b.started_at_wall);

  for (const session of unrewarded) {
    const wallMs = session.started_at_wall > 1e12 ? session.started_at_wall : session.started_at_wall * 1000;
    const sessionDate = new Date(wallMs).toISOString().slice(0, 10);
    const coinsEarned = session.target_duration * 2;

    // Streak logic
    const lastDate = student.last_focus_date;
    const yesterday = new Date(Date.now() - 86400000).toISOString().slice(0, 10);

    if (!lastDate || sessionDate > lastDate) {
      if (!lastDate || lastDate === yesterday || lastDate === sessionDate) {
        if (lastDate !== sessionDate) student.focus_streak += 1;
      } else {
        student.focus_streak = 1;
      }
      student.last_focus_date = sessionDate;
    }

    student.coins += coinsEarned;
    if (sessionDate === today) student.today_focus_minutes += session.target_duration;
    student.updated_at = Date.now();
    session.rewarded = true;
  }

  if (unrewarded.length > 0) saveDb();

  return {
    id: student.id,
    coins: student.coins,
    focus_streak: student.focus_streak,
    last_focus_date: student.last_focus_date,
    today_focus_minutes: student.today_focus_minutes,
  };
}

export function getFullState(studentId: string) {
  const db = getDb();

  const tasks    = Object.values(db.tasks).filter(t => t.student_id === studentId);
  const sessions = Object.values(db.sessions).filter(s => s.student_id === studentId);
  const subjects = Object.values(db.subjects).filter(s => s.student_id === studentId);
  const chapters = Object.values(db.chapters).filter(c => c.student_id === studentId);
  const student  = db.students[studentId] ?? null;

  return { tasks, sessions, subjects, chapters, student };
}
