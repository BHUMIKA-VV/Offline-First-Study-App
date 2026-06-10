import { dbGet, dbSet, getClientId, advanceClock } from '../db/localDb';
import { FocusSession, Task, StudentState, Subject, Chapter } from '../store/types';

const BACKEND_URL = process.env.EXPO_PUBLIC_BACKEND_URL || 'http://localhost:3001';

export interface SyncPayload {
  device_id: string;
  student_id: string;
  task_changes: Task[];
  session_changes: FocusSession[];
  client_time: number;
}

export interface ServerState {
  tasks: Task[];
  sessions: FocusSession[];
  student: StudentState;
  subjects: Subject[];
  chapters: Chapter[];
  server_time: number;
}

// Pull unsynced items from local storage
async function getPendingTasks(): Promise<Task[]> {
  const tasks = (await dbGet<Task[]>('tasks')) ?? [];
  return tasks.filter(t => !t.synced);
}

async function getPendingSessions(): Promise<FocusSession[]> {
  const sessions = (await dbGet<FocusSession[]>('sessions')) ?? [];
  return sessions.filter(s => !s.synced && s.status !== 'in_progress');
}

// Merge server state into local storage (server wins on conflicts — server already resolved them)
export async function mergeServerState(serverState: ServerState): Promise<void> {
  // Tasks: server state is authoritative after merge
  await dbSet('tasks', serverState.tasks.map(t => ({ ...t, synced: true })));

  // Sessions: merge — local in_progress sessions are preserved
  const localSessions = (await dbGet<FocusSession[]>('sessions')) ?? [];
  const inProgress = localSessions.filter(s => s.status === 'in_progress');
  const serverIds = new Set(serverState.sessions.map(s => s.id));
  const merged = [
    ...serverState.sessions.map(s => ({ ...s, synced: true })),
    ...inProgress.filter(s => !serverIds.has(s.id)),
  ];
  await dbSet('sessions', merged);

  // Student state
  await dbSet('student', serverState.student);

  // Subjects and chapters (read-only, just cache)
  if (serverState.subjects?.length) await dbSet('subjects', serverState.subjects);
  if (serverState.chapters?.length) await dbSet('chapters', serverState.chapters);

  // Advance local logical clock
  await advanceClock(serverState.server_time);
}

// Main sync: push pending changes, pull server state
export async function syncWithServer(): Promise<ServerState | null> {
  try {
    const pendingTasks = await getPendingTasks();
    const pendingSessions = await getPendingSessions();

    const payload: SyncPayload = {
      device_id: getClientId(),
      student_id: 'student_001',
      task_changes: pendingTasks,
      session_changes: pendingSessions,
      client_time: Date.now(),
    };

    const response = await fetch(`${BACKEND_URL}/api/sync`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });

    if (!response.ok) {
      throw new Error(`Sync failed: ${response.status}`);
    }

    const serverState = (await response.json()) as ServerState;
    await mergeServerState(serverState);
    return serverState;
  } catch (err) {
    console.warn('[sync] Offline or error:', err);
    return null;
  }
}

// Fetch current server state without pushing changes (used by dev panel)
export async function fetchServerState(): Promise<ServerState | null> {
  try {
    const r = await fetch(`${BACKEND_URL}/api/sync/state/student_001`);
    if (!r.ok) return null;
    return (await r.json()) as ServerState;
  } catch {
    return null;
  }
}

// Fetch notification log from mock sink
export async function fetchNotifications(): Promise<any[]> {
  try {
    const r = await fetch(`${BACKEND_URL}/api/notify`);
    if (!r.ok) return [];
    const data = await r.json();
    return data.notifications ?? [];
  } catch {
    return [];
  }
}
