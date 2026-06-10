import { useState, useEffect } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, Switch } from 'react-native';
import { useAppStore } from '../../src/store/appStore';
import { fetchServerState, fetchNotifications } from '../../src/sync/syncEngine';
import { getClientId } from '../../src/db/localDb';

const C = { bg: '#0F0F23', card: '#1A1A3E', accent: '#6C63FF', text: '#E0E0FF', muted: '#888', success: '#4CAF50', danger: '#F44336', warn: '#FF9800' };

export default function DevPanelScreen() {
  const isOnline      = useAppStore(s => s.isOnline);
  const isSyncing     = useAppStore(s => s.isSyncing);
  const setOnline     = useAppStore(s => s.setOnline);
  const sync          = useAppStore(s => s.sync);
  const tasks         = useAppStore(s => s.tasks);
  const sessions      = useAppStore(s => s.sessions);
  const student       = useAppStore(s => s.student);
  const updateTask    = useAppStore(s => s.updateTaskStatus);
  const deleteTask    = useAppStore(s => s.deleteTask);
  const startFocus    = useAppStore(s => s.startFocusSession);
  const completeFocus = useAppStore(s => s.completeFocusSession);
  const abandonFocus  = useAppStore(s => s.abandonFocusSession);
  const active        = useAppStore(s => s.activeFocusSession);

  const [serverState, setServerState]     = useState<any>(null);
  const [notifications, setNotifications] = useState<any[]>([]);
  const [log, setLog]                     = useState<string[]>([]);

  function addLog(msg: string) {
    setLog(prev => [`[${new Date().toLocaleTimeString()}] ${msg}`, ...prev.slice(0, 29)]);
  }

  async function refreshServerState() {
    const s = await fetchServerState();
    setServerState(s);
    addLog('Fetched server state');
  }

  async function refreshNotifications() {
    const n = await fetchNotifications();
    setNotifications(n);
    addLog(`Fetched ${n.length} notifications`);
  }

  useEffect(() => {
    refreshServerState();
    refreshNotifications();
    const interval = setInterval(() => {
      refreshNotifications();
    }, 3000);
    return () => clearInterval(interval);
  }, []);

  const pendingTasks    = tasks.filter(t => !t.synced);
  const pendingSessions = sessions.filter(s => !s.synced && s.status !== 'in_progress');

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      <Text style={styles.title}>Dev Panel — {getClientId()}</Text>

      {/* Network toggle */}
      <SectionCard title="Network">
        <View style={styles.row}>
          <Text style={styles.label}>Online</Text>
          <Switch
            value={isOnline}
            onValueChange={v => { setOnline(v); addLog(v ? 'Went online' : 'Went offline'); }}
            trackColor={{ false: C.danger, true: C.success }}
            thumbColor="#fff"
          />
          <View style={[styles.dot, { backgroundColor: isOnline ? C.success : C.danger }]} />
          <Text style={styles.statusText}>{isOnline ? 'Online' : 'OFFLINE'}</Text>
        </View>
        <TouchableOpacity style={styles.btn} onPress={() => { sync(); addLog('Manual sync triggered'); }}>
          <Text style={styles.btnText}>{isSyncing ? 'Syncing...' : '↻ Sync Now'}</Text>
        </TouchableOpacity>
      </SectionCard>

      {/* Scenario buttons */}
      <SectionCard title="Scenarios">
        <ScenarioBtn label="▶ Start 5m focus session" onPress={async () => { await startFocus(5); addLog('Started 5m focus session'); }} />
        <ScenarioBtn label="✅ Complete active session" onPress={async () => { if (!active) { addLog('No active session'); return; } await completeFocus(); addLog('Completed focus session'); }} />
        <ScenarioBtn label="❌ Abandon (give up)" onPress={async () => { if (!active) { addLog('No active session'); return; } await abandonFocus('give_up'); addLog('Abandoned (give_up)'); }} />
        <ScenarioBtn label="📚 Mark task_01 → not_started" onPress={async () => { await updateTask('task_01', 'not_started'); addLog('task_01 → not_started'); }} />
        <ScenarioBtn label="📚 Mark task_01 → done" onPress={async () => { await updateTask('task_01', 'done'); addLog('task_01 → done'); }} />
        <ScenarioBtn label="📚 Mark task_02 → in_progress" onPress={async () => { await updateTask('task_02', 'in_progress'); addLog('task_02 → in_progress'); }} />
        <ScenarioBtn label="🗑 Delete task_03" onPress={async () => { await deleteTask('task_03'); addLog('task_03 deleted'); }} />
        <ScenarioBtn label="🔄 Refresh server state" onPress={refreshServerState} />
        <ScenarioBtn label="🔔 Refresh notifications" onPress={refreshNotifications} />
      </SectionCard>

      {/* Local state */}
      <SectionCard title={`Local State (${getClientId()})`}>
        <Row label="Coins"         value={String(student.coins)} />
        <Row label="Streak"        value={`${student.focus_streak} days`} />
        <Row label="Today focus"   value={`${student.today_focus_minutes} min`} />
        <Row label="Total tasks"   value={String(tasks.filter(t => !t.deleted).length)} />
        <Row label="Pending tasks" value={String(pendingTasks.length)} warn={pendingTasks.length > 0} />
        <Row label="Total sessions"  value={String(sessions.length)} />
        <Row label="Pending sessions" value={String(pendingSessions.length)} warn={pendingSessions.length > 0} />
        <Row label="Active session" value={active ? `${active.target_duration}m in progress` : 'none'} />
      </SectionCard>

      {/* Server state */}
      <SectionCard title="Server State">
        {serverState ? (
          <>
            <Row label="Coins"       value={String(serverState.student?.coins ?? '?')} />
            <Row label="Streak"      value={String(serverState.student?.focus_streak ?? '?')} />
            <Row label="Sessions"    value={String(serverState.sessions?.length ?? '?')} />
            <Row label="Completed"   value={String(serverState.sessions?.filter((s: any) => s.status === 'completed').length ?? '?')} />
            <Row label="Rewarded"    value={String(serverState.sessions?.filter((s: any) => s.rewarded).length ?? '?')} />
            <Row label="Notified"    value={String(serverState.sessions?.filter((s: any) => s.notified).length ?? '?')} />
          </>
        ) : (
          <Text style={styles.muted}>No server state fetched</Text>
        )}
      </SectionCard>

      {/* Notifications */}
      <SectionCard title={`n8n Notifications (${notifications.length})`}>
        {notifications.length === 0 ? (
          <Text style={styles.muted}>No notifications yet</Text>
        ) : (
          notifications.slice(0, 5).map((n, i) => (
            <View key={i} style={styles.notifCard}>
              <Text style={styles.notifTime}>{new Date(n.received_at).toLocaleTimeString()}</Text>
              <Text style={styles.notifText}>Session: {n.payload?.session_id?.slice(0, 8)}...</Text>
              <Text style={styles.notifText}>Streak: {n.payload?.focus_streak} | Coins: +{n.payload?.coins_earned}</Text>
            </View>
          ))
        )}
      </SectionCard>

      {/* Event log */}
      <SectionCard title="Event Log">
        {log.length === 0 ? (
          <Text style={styles.muted}>No events</Text>
        ) : (
          log.map((entry, i) => (
            <Text key={i} style={styles.logEntry}>{entry}</Text>
          ))
        )}
      </SectionCard>
    </ScrollView>
  );
}

function SectionCard({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <View style={styles.sectionCard}>
      <Text style={styles.sectionTitle}>{title}</Text>
      {children}
    </View>
  );
}

function ScenarioBtn({ label, onPress }: { label: string; onPress: () => void }) {
  return (
    <TouchableOpacity style={styles.scenarioBtn} onPress={onPress}>
      <Text style={styles.scenarioBtnText}>{label}</Text>
    </TouchableOpacity>
  );
}

function Row({ label, value, warn }: { label: string; value: string; warn?: boolean }) {
  return (
    <View style={styles.row}>
      <Text style={styles.label}>{label}</Text>
      <Text style={[styles.value, warn && styles.warnText]}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  screen:       { flex: 1, backgroundColor: C.bg },
  content:      { padding: 16, paddingBottom: 40 },
  title:        { color: C.text, fontSize: 20, fontWeight: 'bold', marginBottom: 16 },
  sectionCard:  { backgroundColor: C.card, borderRadius: 12, padding: 14, marginBottom: 12 },
  sectionTitle: { color: C.accent, fontSize: 13, fontWeight: '700', textTransform: 'uppercase', letterSpacing: 1, marginBottom: 10 },
  row:          { flexDirection: 'row', alignItems: 'center', paddingVertical: 4, gap: 8 },
  label:        { color: C.muted, fontSize: 13, flex: 1 },
  value:        { color: C.text, fontSize: 13, fontWeight: '600' },
  warnText:     { color: C.warn },
  statusText:   { color: C.text, fontSize: 13 },
  dot:          { width: 8, height: 8, borderRadius: 4 },
  btn:          { backgroundColor: C.accent, borderRadius: 8, padding: 10, alignItems: 'center', marginTop: 8 },
  btnText:      { color: '#fff', fontWeight: '600' },
  scenarioBtn:  { backgroundColor: '#252550', borderRadius: 8, padding: 10, marginBottom: 6 },
  scenarioBtnText: { color: C.text, fontSize: 13 },
  muted:        { color: C.muted, fontSize: 13 },
  notifCard:    { backgroundColor: '#1a2a1a', borderRadius: 8, padding: 8, marginBottom: 6, borderLeftWidth: 3, borderLeftColor: C.success },
  notifTime:    { color: C.muted, fontSize: 11, marginBottom: 2 },
  notifText:    { color: C.text, fontSize: 12 },
  logEntry:     { color: C.muted, fontSize: 11, fontFamily: 'monospace', paddingVertical: 1 },
});
