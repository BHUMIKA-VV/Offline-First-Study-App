import { useState } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity } from 'react-native';
import { useAppStore } from '../../src/store/appStore';
import { Task } from '../../src/store/types';

const C = { bg: '#0F0F23', card: '#1A1A3E', accent: '#6C63FF', text: '#E0E0FF', muted: '#888', success: '#4CAF50', warn: '#FF9800' };

const STATUS_COLORS: Record<string, string> = {
  done:         '#4CAF50',
  in_progress:  '#FF9800',
  not_started:  '#555',
};

const STATUS_LABEL: Record<string, string> = {
  done:         'Done',
  in_progress:  'In Progress',
  not_started:  'Not Started',
};

const NEXT_STATUS: Record<string, Task['status']> = {
  not_started: 'in_progress',
  in_progress: 'done',
  done:        'not_started',
};

export default function SyllabusScreen() {
  const subjectProgress = useAppStore(s => s.getSubjectProgress());
  const updateTaskStatus = useAppStore(s => s.updateTaskStatus);
  const deleteTask       = useAppStore(s => s.deleteTask);
  const [expanded, setExpanded] = useState<Set<string>>(new Set(['sub_math']));

  const toggleSubject = (id: string) => {
    setExpanded(prev => {
      const next = new Set(prev);
      next.has(id) ? next.delete(id) : next.add(id);
      return next;
    });
  };

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      <Text style={styles.header}>My Syllabus</Text>
      {subjectProgress.map(sp => (
        <View key={sp.subject.id} style={styles.subjectCard}>
          <TouchableOpacity style={styles.subjectHeader} onPress={() => toggleSubject(sp.subject.id)}>
            <View style={[styles.subjectBadge, { backgroundColor: sp.subject.color + '33', borderColor: sp.subject.color }]}>
              <Text style={[styles.subjectBadgeText, { color: sp.subject.color }]}>{sp.subject.name[0]}</Text>
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.subjectName}>{sp.subject.name}</Text>
              <Text style={styles.subjectPct}>{sp.percent}% complete</Text>
            </View>
            <View style={styles.progressPill}>
              <View style={[styles.progressFill, { width: `${sp.percent}%` as any, backgroundColor: sp.subject.color }]} />
            </View>
            <Text style={{ color: C.muted, marginLeft: 8 }}>{expanded.has(sp.subject.id) ? '▾' : '▸'}</Text>
          </TouchableOpacity>

          {expanded.has(sp.subject.id) && sp.chapters.map(cp => (
            <View key={cp.chapter.id} style={styles.chapterBlock}>
              <View style={styles.chapterHeader}>
                <Text style={styles.chapterName}>{cp.chapter.name}</Text>
                <Text style={styles.chapterPct}>{cp.completedCount}/{cp.totalCount}</Text>
              </View>
              {cp.tasks.filter(t => !t.deleted).map(task => (
                <View key={task.id} style={styles.taskRow}>
                  <TouchableOpacity
                    style={[styles.statusBadge, { backgroundColor: STATUS_COLORS[task.status] + '22', borderColor: STATUS_COLORS[task.status] }]}
                    onPress={() => updateTaskStatus(task.id, NEXT_STATUS[task.status])}
                  >
                    <Text style={[styles.statusText, { color: STATUS_COLORS[task.status] }]}>
                      {STATUS_LABEL[task.status]}
                    </Text>
                  </TouchableOpacity>
                  <Text style={[styles.taskTitle, task.status === 'done' && styles.taskDone]}>{task.title}</Text>
                  <View style={styles.taskMeta}>
                    {!task.synced && <Text style={styles.pendingDot}>⏳</Text>}
                    <TouchableOpacity onPress={() => deleteTask(task.id)}>
                      <Text style={styles.deleteBtn}>✕</Text>
                    </TouchableOpacity>
                  </View>
                </View>
              ))}
            </View>
          ))}
        </View>
      ))}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen:   { flex: 1, backgroundColor: C.bg },
  content:  { padding: 16, paddingBottom: 40 },
  header:   { color: C.text, fontSize: 22, fontWeight: 'bold', marginBottom: 16 },
  subjectCard: { backgroundColor: C.card, borderRadius: 14, marginBottom: 12, overflow: 'hidden' },
  subjectHeader: { flexDirection: 'row', alignItems: 'center', padding: 14, gap: 10 },
  subjectBadge: { width: 36, height: 36, borderRadius: 10, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  subjectBadgeText: { fontWeight: 'bold', fontSize: 16 },
  subjectName: { color: C.text, fontSize: 15, fontWeight: '600' },
  subjectPct:  { color: C.muted, fontSize: 12 },
  progressPill: { width: 60, height: 6, backgroundColor: '#252550', borderRadius: 3, overflow: 'hidden' },
  progressFill: { height: 6, borderRadius: 3 },
  chapterBlock: { borderTopWidth: 1, borderTopColor: '#252550', paddingHorizontal: 14, paddingVertical: 10 },
  chapterHeader: { flexDirection: 'row', alignItems: 'center', marginBottom: 8 },
  chapterName:   { color: C.muted, fontSize: 13, fontWeight: '600', flex: 1, textTransform: 'uppercase', letterSpacing: 0.5 },
  chapterPct:    { color: C.muted, fontSize: 12 },
  taskRow:  { flexDirection: 'row', alignItems: 'center', paddingVertical: 6, gap: 8 },
  statusBadge: { borderWidth: 1, borderRadius: 6, paddingHorizontal: 6, paddingVertical: 2 },
  statusText:  { fontSize: 10, fontWeight: '600' },
  taskTitle:   { flex: 1, color: C.text, fontSize: 14 },
  taskDone:    { color: C.muted, textDecorationLine: 'line-through' },
  taskMeta:    { flexDirection: 'row', alignItems: 'center', gap: 8 },
  pendingDot:  { fontSize: 12 },
  deleteBtn:   { color: '#555', fontSize: 14, paddingHorizontal: 4 },
});
