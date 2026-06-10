import fs from 'fs';
import path from 'path';

const DB_PATH = process.env.DATA_DIR
  ? path.join(process.env.DATA_DIR, 'alcovia-data.json')
  : path.join(__dirname, '../../alcovia-data.json');

export interface DbStudent {
  id: string;
  coins: number;
  focus_streak: number;
  last_focus_date: string | null;
  today_focus_minutes: number;
  last_today_date: string | null;
  updated_at: number;
}

export interface DbTask {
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

export interface DbFocusSession {
  id: string;
  student_id: string;
  device_id: string;
  target_duration: number;
  started_at_logical: number;
  started_at_wall: number;
  completed_at?: number;
  status: 'in_progress' | 'completed' | 'abandoned';
  abandon_reason?: 'give_up' | 'app_switch';
  rewarded: boolean;
  notified: boolean;
  created_at: number;
}

export interface DbSubject {
  id: string;
  student_id: string;
  name: string;
  color: string;
}

export interface DbChapter {
  id: string;
  subject_id: string;
  student_id: string;
  name: string;
  order_idx: number;
}

export interface Database {
  students: Record<string, DbStudent>;
  tasks: Record<string, DbTask>;
  sessions: Record<string, DbFocusSession>;
  subjects: Record<string, DbSubject>;
  chapters: Record<string, DbChapter>;
}

let _db: Database | null = null;

function getTodayStr(): string {
  return new Date().toISOString().slice(0, 10);
}

export function getDb(): Database {
  if (_db) return _db;

  if (fs.existsSync(DB_PATH)) {
    _db = JSON.parse(fs.readFileSync(DB_PATH, 'utf-8')) as Database;
    return _db;
  }

  _db = {
    students: {},
    tasks: {},
    sessions: {},
    subjects: {},
    chapters: {},
  };

  // Seed student
  _db.students['student_001'] = {
    id: 'student_001',
    coins: 120,
    focus_streak: 3,
    last_focus_date: getTodayStr(),
    today_focus_minutes: 45,
    last_today_date: getTodayStr(),
    updated_at: Date.now(),
  };

  // Seed subjects
  const subjects: DbSubject[] = [
    { id: 'sub_math', student_id: 'student_001', name: 'Mathematics', color: '#FF6B6B' },
    { id: 'sub_sci',  student_id: 'student_001', name: 'Science',     color: '#4ECDC4' },
    { id: 'sub_eng',  student_id: 'student_001', name: 'English',     color: '#45B7D1' },
  ];
  for (const s of subjects) _db.subjects[s.id] = s;

  // Seed chapters
  const chapters: DbChapter[] = [
    { id: 'ch_alg',  subject_id: 'sub_math', student_id: 'student_001', name: 'Algebra',    order_idx: 0 },
    { id: 'ch_geo',  subject_id: 'sub_math', student_id: 'student_001', name: 'Geometry',   order_idx: 1 },
    { id: 'ch_phys', subject_id: 'sub_sci',  student_id: 'student_001', name: 'Physics',    order_idx: 0 },
    { id: 'ch_chem', subject_id: 'sub_sci',  student_id: 'student_001', name: 'Chemistry',  order_idx: 1 },
    { id: 'ch_gram', subject_id: 'sub_eng',  student_id: 'student_001', name: 'Grammar',    order_idx: 0 },
    { id: 'ch_lit',  subject_id: 'sub_eng',  student_id: 'student_001', name: 'Literature', order_idx: 1 },
  ];
  for (const c of chapters) _db.chapters[c.id] = c;

  // Seed tasks
  const tasks: Omit<DbTask, 'logical_clock' | 'device_id' | 'updated_at' | 'deleted'>[] = [
    { id: 'task_01', student_id: 'student_001', chapter_id: 'ch_alg',  subject_id: 'sub_math', title: 'Linear Equations',       status: 'done' },
    { id: 'task_02', student_id: 'student_001', chapter_id: 'ch_alg',  subject_id: 'sub_math', title: 'Quadratic Equations',    status: 'in_progress' },
    { id: 'task_03', student_id: 'student_001', chapter_id: 'ch_alg',  subject_id: 'sub_math', title: 'Polynomials',            status: 'not_started' },
    { id: 'task_04', student_id: 'student_001', chapter_id: 'ch_geo',  subject_id: 'sub_math', title: 'Triangles',              status: 'done' },
    { id: 'task_05', student_id: 'student_001', chapter_id: 'ch_geo',  subject_id: 'sub_math', title: 'Circles',                status: 'not_started' },
    { id: 'task_06', student_id: 'student_001', chapter_id: 'ch_phys', subject_id: 'sub_sci',  title: 'Laws of Motion',         status: 'done' },
    { id: 'task_07', student_id: 'student_001', chapter_id: 'ch_phys', subject_id: 'sub_sci',  title: 'Work & Energy',          status: 'done' },
    { id: 'task_08', student_id: 'student_001', chapter_id: 'ch_phys', subject_id: 'sub_sci',  title: 'Waves',                  status: 'in_progress' },
    { id: 'task_09', student_id: 'student_001', chapter_id: 'ch_chem', subject_id: 'sub_sci',  title: 'Periodic Table',         status: 'done' },
    { id: 'task_10', student_id: 'student_001', chapter_id: 'ch_chem', subject_id: 'sub_sci',  title: 'Chemical Bonding',       status: 'not_started' },
    { id: 'task_11', student_id: 'student_001', chapter_id: 'ch_gram', subject_id: 'sub_eng',  title: 'Tenses',                 status: 'done' },
    { id: 'task_12', student_id: 'student_001', chapter_id: 'ch_gram', subject_id: 'sub_eng',  title: 'Articles & Prepositions',status: 'in_progress' },
    { id: 'task_13', student_id: 'student_001', chapter_id: 'ch_lit',  subject_id: 'sub_eng',  title: 'Shakespeare Sonnets',    status: 'not_started' },
    { id: 'task_14', student_id: 'student_001', chapter_id: 'ch_lit',  subject_id: 'sub_eng',  title: 'Modern Poetry',          status: 'not_started' },
  ];
  for (const t of tasks) {
    _db.tasks[t.id] = { ...t, deleted: false, logical_clock: 0, device_id: 'seed', updated_at: Date.now() };
  }

  saveDb();
  return _db;
}

export function saveDb(): void {
  if (_db) {
    fs.writeFileSync(DB_PATH, JSON.stringify(_db, null, 2), 'utf-8');
  }
}
