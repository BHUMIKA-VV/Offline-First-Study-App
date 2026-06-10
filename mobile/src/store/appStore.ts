import { create } from 'zustand';
import { v4 as uuidv4 } from 'uuid';
import { dbGet, dbSet, getClientId, nextClock } from '../db/localDb';
import { syncWithServer } from '../sync/syncEngine';
import {
  Task, FocusSession, StudentState, Subject, Chapter,
  SubjectProgress, ChapterProgress,
} from './types';

interface AppState {
  // Data
  tasks: Task[];
  sessions: FocusSession[];
  student: StudentState;
  subjects: Subject[];
  chapters: Chapter[];

  // Active focus session
  activeFocusSession: FocusSession | null;
  focusElapsedSeconds: number;

  // Sync / connectivity
  isOnline: boolean;
  isSyncing: boolean;
  lastSyncAt: number | null;

  // Actions
  loadLocalState: () => Promise<void>;
  setOnline: (online: boolean) => void;
  sync: () => Promise<void>;

  // Focus
  startFocusSession: (targetMinutes: number) => Promise<void>;
  completeFocusSession: () => Promise<void>;
  abandonFocusSession: (reason: 'give_up' | 'app_switch') => Promise<void>;
  tickFocusSession: () => void;

  // Syllabus
  updateTaskStatus: (taskId: string, status: Task['status']) => Promise<void>;
  deleteTask: (taskId: string) => Promise<void>;

  // Computed
  getSubjectProgress: () => SubjectProgress[];
  getSyncedSessionsCount: () => number;
  getPendingCount: () => number;
}

const DEFAULT_STUDENT: StudentState = {
  id: 'student_001',
  coins: 0,
  focus_streak: 0,
  last_focus_date: null,
  today_focus_minutes: 0,
};

export const useAppStore = create<AppState>((set, get) => ({
  tasks: [],
  sessions: [],
  student: DEFAULT_STUDENT,
  subjects: [],
  chapters: [],
  activeFocusSession: null,
  focusElapsedSeconds: 0,
  isOnline: true,
  isSyncing: false,
  lastSyncAt: null,

  loadLocalState: async () => {
    const tasks    = (await dbGet<Task[]>('tasks'))           ?? [];
    const sessions = (await dbGet<FocusSession[]>('sessions')) ?? [];
    const student  = (await dbGet<StudentState>('student'))    ?? DEFAULT_STUDENT;
    const subjects = (await dbGet<Subject[]>('subjects'))      ?? [];
    const chapters = (await dbGet<Chapter[]>('chapters'))      ?? [];

    // Restore any in-progress session
    const active = sessions.find(s => s.status === 'in_progress') ?? null;
    const elapsed = active
      ? Math.floor((Date.now() - active.started_at_wall) / 1000)
      : 0;

    set({ tasks, sessions, student, subjects, chapters, activeFocusSession: active, focusElapsedSeconds: elapsed });
  },

  setOnline: (online: boolean) => {
    set({ isOnline: online });
    if (online) {
      get().sync();
    }
  },

  sync: async () => {
    if (!get().isOnline || get().isSyncing) return;
    set({ isSyncing: true });
    try {
      const serverState = await syncWithServer();
      if (serverState) {
        const tasks    = (await dbGet<Task[]>('tasks'))           ?? [];
        const sessions = (await dbGet<FocusSession[]>('sessions')) ?? [];
        const student  = (await dbGet<StudentState>('student'))    ?? DEFAULT_STUDENT;
        const subjects = (await dbGet<Subject[]>('subjects'))      ?? [];
        const chapters = (await dbGet<Chapter[]>('chapters'))      ?? [];
        const active   = sessions.find(s => s.status === 'in_progress') ?? null;

        set({ tasks, sessions, student, subjects, chapters, activeFocusSession: active, lastSyncAt: Date.now() });
      }
    } finally {
      set({ isSyncing: false });
    }
  },

  // ---- Focus ----

  startFocusSession: async (targetMinutes: number) => {
    const clock = await nextClock();
    const session: FocusSession = {
      id: uuidv4(),
      student_id: 'student_001',
      device_id: getClientId(),
      target_duration: targetMinutes,
      started_at_logical: clock,
      started_at_wall: Date.now(),
      status: 'in_progress',
      synced: false,
    };

    const sessions = [...get().sessions, session];
    await dbSet('sessions', sessions);
    set({ sessions, activeFocusSession: session, focusElapsedSeconds: 0 });
  },

  tickFocusSession: () => {
    set(state => ({ focusElapsedSeconds: state.focusElapsedSeconds + 1 }));
  },

  completeFocusSession: async () => {
    const active = get().activeFocusSession;
    if (!active) return;

    const completed: FocusSession = {
      ...active,
      status: 'completed',
      completed_at: Date.now(),
      synced: false,
    };

    // Update local student state optimistically
    const student = { ...get().student };
    const today = new Date().toISOString().slice(0, 10);
    const coinsEarned = active.target_duration * 2;
    student.coins += coinsEarned;
    student.today_focus_minutes += active.target_duration;
    if (student.last_focus_date !== today) {
      const yesterday = new Date(Date.now() - 86400000).toISOString().slice(0, 10);
      student.focus_streak = (student.last_focus_date === yesterday) ? student.focus_streak + 1 : 1;
      student.last_focus_date = today;
    }

    const sessions = get().sessions.map(s => s.id === active.id ? completed : s);
    await dbSet('sessions', sessions);
    await dbSet('student', student);
    set({ sessions, activeFocusSession: null, focusElapsedSeconds: 0, student });

    if (get().isOnline) get().sync();
  },

  abandonFocusSession: async (reason) => {
    const active = get().activeFocusSession;
    if (!active) return;

    const abandoned: FocusSession = {
      ...active,
      status: 'abandoned',
      abandon_reason: reason,
      completed_at: Date.now(),
      synced: false,
    };

    const sessions = get().sessions.map(s => s.id === active.id ? abandoned : s);
    await dbSet('sessions', sessions);
    set({ sessions, activeFocusSession: null, focusElapsedSeconds: 0 });

    if (get().isOnline) get().sync();
  },

  // ---- Syllabus ----

  updateTaskStatus: async (taskId: string, status: Task['status']) => {
    const clock = await nextClock();
    const tasks = get().tasks.map(t =>
      t.id === taskId
        ? { ...t, status, logical_clock: clock, device_id: getClientId(), updated_at: Date.now(), synced: false }
        : t
    );
    await dbSet('tasks', tasks);
    set({ tasks });
    if (get().isOnline) get().sync();
  },

  deleteTask: async (taskId: string) => {
    const clock = await nextClock();
    const tasks = get().tasks.map(t =>
      t.id === taskId
        ? { ...t, deleted: true, logical_clock: clock, device_id: getClientId(), updated_at: Date.now(), synced: false }
        : t
    );
    await dbSet('tasks', tasks);
    set({ tasks });
    if (get().isOnline) get().sync();
  },

  // ---- Computed ----

  getSubjectProgress: () => {
    const { tasks, subjects, chapters } = get();
    const activeTasks = tasks.filter(t => !t.deleted);

    return subjects.map(subject => {
      const subjectChapters = chapters.filter(c => c.subject_id === subject.id);

      const chapterProgress: ChapterProgress[] = subjectChapters.map(chapter => {
        const chapterTasks = activeTasks.filter(t => t.chapter_id === chapter.id);
        const completedCount = chapterTasks.filter(t => t.status === 'done').length;
        const totalCount = chapterTasks.length;
        const percent = totalCount > 0 ? Math.round((completedCount / totalCount) * 100) : 0;
        return { chapter, tasks: chapterTasks, completedCount, totalCount, percent };
      });

      const allDone = chapterProgress.reduce((s, c) => s + c.completedCount, 0);
      const allTotal = chapterProgress.reduce((s, c) => s + c.totalCount, 0);
      const percent = allTotal > 0 ? Math.round((allDone / allTotal) * 100) : 0;

      return { subject, chapters: chapterProgress, percent };
    });
  },

  getSyncedSessionsCount: () =>
    get().sessions.filter(s => s.synced && s.status === 'completed').length,

  getPendingCount: () =>
    get().tasks.filter(t => !t.synced).length +
    get().sessions.filter(s => !s.synced && s.status !== 'in_progress').length,
}));
