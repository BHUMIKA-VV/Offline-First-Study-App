import { View, Text, StyleSheet, ScrollView, TouchableOpacity } from 'react-native';
import { useAppStore } from '../../src/store/appStore';
import { getClientId } from '../../src/db/localDb';

const C = { bg: '#0F0F23', card: '#1A1A3E', accent: '#6C63FF', text: '#E0E0FF', muted: '#888', success: '#4CAF50', warn: '#FF9800' };

export default function HomeScreen() {
  const student   = useAppStore(s => s.student);
  const sessions  = useAppStore(s => s.sessions);
  const isOnline  = useAppStore(s => s.isOnline);
  const isSyncing = useAppStore(s => s.isSyncing);
  const lastSync  = useAppStore(s => s.lastSyncAt);
  const pending   = useAppStore(s => s.getPendingCount());
  const sync      = useAppStore(s => s.sync);
  const subjectProgress = useAppStore(s => s.getSubjectProgress());

  const completedToday = sessions.filter(s =>
    s.status === 'completed' && new Date(s.started_at_wall).toISOString().slice(0, 10) === new Date().toISOString().slice(0, 10)
  ).length;

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      <View style={styles.heroCard}>
        <Text style={styles.heroGreeting}>Hey, Student! 👋</Text>
        <Text style={styles.heroDevice}>{getClientId() === 'device_B' ? 'Device B' : 'Device A'}</Text>
        <View style={styles.statsRow}>
          <StatBox label="Coins" value={`${student.coins} 🪙`} />
          <StatBox label="Streak" value={`${student.focus_streak} 🔥`} />
          <StatBox label="Today" value={`${student.today_focus_minutes}m`} />
        </View>
      </View>

      <View style={styles.syncCard}>
        <View style={styles.syncRow}>
          <View style={[styles.dot, { backgroundColor: isOnline ? C.success : '#F44336' }]} />
          <Text style={styles.syncStatus}>{isOnline ? (isSyncing ? 'Syncing...' : 'Online') : 'Offline'}</Text>
          {pending > 0 && <Text style={styles.pendingBadge}>{pending} pending</Text>}
        </View>
        {lastSync && <Text style={styles.lastSync}>Last sync: {new Date(lastSync).toLocaleTimeString()}</Text>}
        {isOnline && !isSyncing && (
          <TouchableOpacity style={styles.syncBtn} onPress={sync}>
            <Text style={styles.syncBtnText}>Sync Now</Text>
          </TouchableOpacity>
        )}
      </View>

      <Text style={styles.sectionTitle}>Today's Sessions</Text>
      <View style={styles.card}>
        <Text style={styles.statLarge}>{completedToday}</Text>
        <Text style={styles.statLabel}>sessions completed today</Text>
      </View>

      <Text style={styles.sectionTitle}>Subject Progress</Text>
      {subjectProgress.map(sp => (
        <View key={sp.subject.id} style={styles.progressCard}>
          <View style={styles.progressHeader}>
            <View style={[styles.subjectDot, { backgroundColor: sp.subject.color }]} />
            <Text style={styles.subjectName}>{sp.subject.name}</Text>
            <Text style={styles.progressPct}>{sp.percent}%</Text>
          </View>
          <View style={styles.progressBar}>
            <View style={[styles.progressFill, { width: `${sp.percent}%` as any, backgroundColor: sp.subject.color }]} />
          </View>
        </View>
      ))}
    </ScrollView>
  );
}

function StatBox({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.statBox}>
      <Text style={styles.statValue}>{value}</Text>
      <Text style={styles.statLabel}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  screen:   { flex: 1, backgroundColor: C.bg },
  content:  { padding: 16, paddingBottom: 40 },
  heroCard: { backgroundColor: C.card, borderRadius: 16, padding: 20, marginBottom: 12 },
  heroGreeting: { color: C.text, fontSize: 22, fontWeight: 'bold' },
  heroDevice:   { color: C.muted, fontSize: 13, marginBottom: 16 },
  statsRow: { flexDirection: 'row', gap: 12 },
  statBox:  { flex: 1, backgroundColor: '#252550', borderRadius: 10, padding: 12, alignItems: 'center' },
  statValue:{ color: C.text, fontSize: 18, fontWeight: 'bold' },
  statLabel:{ color: C.muted, fontSize: 11, marginTop: 2 },
  syncCard: { backgroundColor: C.card, borderRadius: 12, padding: 14, marginBottom: 12 },
  syncRow:  { flexDirection: 'row', alignItems: 'center', gap: 8 },
  dot:      { width: 8, height: 8, borderRadius: 4 },
  syncStatus:   { color: C.text, fontSize: 14, flex: 1 },
  pendingBadge: { backgroundColor: C.warn, borderRadius: 10, paddingHorizontal: 8, paddingVertical: 2 },
  lastSync:     { color: C.muted, fontSize: 11, marginTop: 4 },
  syncBtn:      { marginTop: 8, backgroundColor: C.accent, borderRadius: 8, padding: 8, alignItems: 'center' },
  syncBtnText:  { color: '#fff', fontWeight: '600' },
  sectionTitle: { color: C.muted, fontSize: 13, fontWeight: '600', marginTop: 16, marginBottom: 8, textTransform: 'uppercase', letterSpacing: 1 },
  card:         { backgroundColor: C.card, borderRadius: 12, padding: 20, alignItems: 'center', marginBottom: 8 },
  statLarge:    { color: C.accent, fontSize: 48, fontWeight: 'bold' },
  progressCard: { backgroundColor: C.card, borderRadius: 12, padding: 14, marginBottom: 8 },
  progressHeader: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 8 },
  subjectDot:   { width: 10, height: 10, borderRadius: 5 },
  subjectName:  { color: C.text, flex: 1, fontSize: 15, fontWeight: '600' },
  progressPct:  { color: C.muted, fontSize: 14 },
  progressBar:  { height: 6, backgroundColor: '#252550', borderRadius: 3, overflow: 'hidden' },
  progressFill: { height: 6, borderRadius: 3 },
});
