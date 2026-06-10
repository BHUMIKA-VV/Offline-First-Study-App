export interface Task {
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
  synced: boolean;
}

export interface FocusSession {
  id: string;
  student_id: string;
  device_id: string;
  target_duration: number; // minutes
  started_at_logical: number;
  started_at_wall: number;
  completed_at?: number;
  status: 'in_progress' | 'completed' | 'abandoned';
  abandon_reason?: 'give_up' | 'app_switch';
  synced: boolean;
}

export interface StudentState {
  id: string;
  coins: number;
  focus_streak: number;
  last_focus_date: string | null;
  today_focus_minutes: number;
}

export interface Subject {
  id: string;
  student_id: string;
  name: string;
  color: string;
}

export interface Chapter {
  id: string;
  subject_id: string;
  student_id: string;
  name: string;
  order_idx: number;
}

export interface ChapterProgress {
  chapter: Chapter;
  tasks: Task[];
  completedCount: number;
  totalCount: number;
  percent: number;
}

export interface SubjectProgress {
  subject: Subject;
  chapters: ChapterProgress[];
  percent: number;
}
