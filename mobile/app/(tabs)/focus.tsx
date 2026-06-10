import { useEffect, useRef, useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, AppState } from 'react-native';
import { useAppStore } from '../../src/store/appStore';

const C = { bg: '#0F0F23', card: '#1A1A3E', accent: '#6C63FF', text: '#E0E0FF', muted: '#888', success: '#4CAF50', danger: '#F44336', warn: '#FF9800' };

const DURATIONS = [5, 10, 25, 45, 60, 90, 120]; // minutes (5m for testing)
const APP_SWITCH_GRACE_MS = 5000; // 5 second grace period

export default function FocusScreen() {
  const active       = useAppStore(s => s.activeFocusSession);
  const elapsed      = useAppStore(s => s.focusElapsedSeconds);
  const tick         = useAppStore(s => s.tickFocusSession);
  const start        = useAppStore(s => s.startFocusSession);
  const complete     = useAppStore(s => s.completeFocusSession);
  const abandon      = useAppStore(s => s.abandonFocusSession);
  const student      = useAppStore(s => s.student);

  const [selectedDuration, setSelectedDuration] = useState(25);
  const intervalRef  = useRef<ReturnType<typeof setInterval> | null>(null);
  const appStateRef  = useRef(AppState.currentState);
  const backgroundAt = useRef<number | null>(null);

  // Timer tick
  useEffect(() => {
    if (active) {
      intervalRef.current = setInterval(() => {
        tick();
      }, 1000);
    } else {
      if (intervalRef.current) clearInterval(intervalRef.current);
    }
    return () => { if (intervalRef.current) clearInterval(intervalRef.current); };
  }, [active?.id]);

  // Auto-complete when target reached
  useEffect(() => {
    if (active && elapsed >= active.target_duration * 60) {
      complete();
    }
  }, [elapsed, active]);

  // App switch detection (web: visibilitychange; native: AppState)
  useEffect(() => {
    if (typeof document !== 'undefined') {
      const handler = () => {
        if (!active) return;
        if (document.hidden) {
          backgroundAt.current = Date.now();
        } else {
          if (backgroundAt.current && Date.now() - backgroundAt.current > APP_SWITCH_GRACE_MS) {
            abandon('app_switch');
          }
          backgroundAt.current = null;
        }
      };
      document.addEventListener('visibilitychange', handler);
      return () => document.removeEventListener('visibilitychange', handler);
    } else {
      const sub = AppState.addEventListener('change', state => {
        if (state === 'background' || state === 'inactive') {
          backgroundAt.current = Date.now();
        } else if (state === 'active') {
          if (backgroundAt.current && Date.now() - backgroundAt.current > APP_SWITCH_GRACE_MS && active) {
            abandon('app_switch');
          }
          backgroundAt.current = null;
        }
        appStateRef.current = state;
      });
      return () => sub.remove();
    }
  }, [active]);

  const targetSeconds = active ? active.target_duration * 60 : selectedDuration * 60;
  const remaining = active ? Math.max(0, targetSeconds - elapsed) : targetSeconds;
  const progress = active ? Math.min(1, elapsed / targetSeconds) : 0;

  const fmt = (s: number) => {
    const m = Math.floor(s / 60).toString().padStart(2, '0');
    const sec = (s % 60).toString().padStart(2, '0');
    return `${m}:${sec}`;
  };

  const circumference = 2 * Math.PI * 90;
  const strokeOffset = circumference * (1 - progress);

  return (
    <View style={styles.screen}>
      <View style={styles.statsRow}>
        <StatChip label="🔥 Streak" value={`${student.focus_streak} days`} />
        <StatChip label="🪙 Coins" value={String(student.coins)} />
        <StatChip label="⏱ Today" value={`${student.today_focus_minutes}m`} />
      </View>

      {/* Ring timer */}
      <View style={styles.ringContainer}>
        <svg width="220" height="220" style={{ transform: 'rotate(-90deg)' } as any}>
          <circle cx="110" cy="110" r="90" fill="none" stroke="#252550" strokeWidth="12" />
          <circle
            cx="110" cy="110" r="90" fill="none"
            stroke={active ? C.accent : C.muted}
            strokeWidth="12"
            strokeDasharray={circumference}
            strokeDashoffset={strokeOffset}
            strokeLinecap="round"
          />
        </svg>
        <View style={styles.ringInner}>
          <Text style={styles.timerText}>{fmt(remaining)}</Text>
          <Text style={styles.timerLabel}>{active ? 'remaining' : `${selectedDuration} min`}</Text>
        </View>
      </View>

      {!active ? (
        <>
          <Text style={styles.sectionLabel}>Choose duration</Text>
          <View style={styles.durationRow}>
            {DURATIONS.map(d => (
              <TouchableOpacity
                key={d}
                style={[styles.durationChip, selectedDuration === d && styles.durationChipActive]}
                onPress={() => setSelectedDuration(d)}
              >
                <Text style={[styles.durationText, selectedDuration === d && styles.durationTextActive]}>{d}m</Text>
              </TouchableOpacity>
            ))}
          </View>
          <TouchableOpacity style={styles.startBtn} onPress={() => start(selectedDuration)}>
            <Text style={styles.startBtnText}>Start Focus Session</Text>
          </TouchableOpacity>
        </>
      ) : (
        <View style={styles.activeControls}>
          <Text style={styles.activeLabel}>Stay focused! Don't switch away.</Text>
          <TouchableOpacity style={styles.giveUpBtn} onPress={() => abandon('give_up')}>
            <Text style={styles.giveUpText}>Give Up</Text>
          </TouchableOpacity>
        </View>
      )}

      {/* Recent sessions */}
      <RecentSessions />
    </View>
  );
}

function RecentSessions() {
  const sessions = useAppStore(s => s.sessions);
  const recent = [...sessions]
    .filter(s => s.status !== 'in_progress')
    .sort((a, b) => (b.started_at_wall ?? 0) - (a.started_at_wall ?? 0))
    .slice(0, 5);

  if (!recent.length) return null;

  return (
    <View style={styles.recentContainer}>
      <Text style={styles.sectionLabel}>Recent Sessions</Text>
      {recent.map(s => (
        <View key={s.id} style={styles.sessionRow}>
          <Text style={{ fontSize: 18 }}>{s.status === 'completed' ? '✅' : '❌'}</Text>
          <View style={{ flex: 1, marginLeft: 8 }}>
            <Text style={styles.sessionTitle}>{s.target_duration} min {s.status === 'completed' ? 'completed' : `abandoned (${s.abandon_reason ?? ''})`}</Text>
            <Text style={styles.sessionSub}>{new Date(s.started_at_wall).toLocaleTimeString()} · {s.device_id} {s.synced ? '✓ synced' : '⏳ pending'}</Text>
          </View>
          {s.status === 'completed' && <Text style={styles.coinsEarned}>+{s.target_duration * 2} 🪙</Text>}
        </View>
      ))}
    </View>
  );
}

function StatChip({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.statChip}>
      <Text style={styles.statValue}>{value}</Text>
      <Text style={styles.statLabel}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  screen:       { flex: 1, backgroundColor: C.bg, padding: 16 },
  statsRow:     { flexDirection: 'row', gap: 8, marginBottom: 24 },
  statChip:     { flex: 1, backgroundColor: C.card, borderRadius: 10, padding: 10, alignItems: 'center' },
  statValue:    { color: C.text, fontSize: 16, fontWeight: 'bold' },
  statLabel:    { color: C.muted, fontSize: 11, marginTop: 2 },
  ringContainer: { alignItems: 'center', justifyContent: 'center', marginBottom: 24, position: 'relative' },
  ringInner:    { position: 'absolute', alignItems: 'center' },
  timerText:    { color: C.text, fontSize: 42, fontWeight: 'bold', fontVariant: ['tabular-nums'] as any },
  timerLabel:   { color: C.muted, fontSize: 14 },
  sectionLabel: { color: C.muted, fontSize: 13, textTransform: 'uppercase', letterSpacing: 1, marginBottom: 10 },
  durationRow:  { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 20 },
  durationChip: { paddingHorizontal: 14, paddingVertical: 8, backgroundColor: C.card, borderRadius: 20, borderWidth: 1, borderColor: '#333' },
  durationChipActive: { backgroundColor: C.accent, borderColor: C.accent },
  durationText: { color: C.muted, fontWeight: '600' },
  durationTextActive: { color: '#fff' },
  startBtn:     { backgroundColor: C.accent, borderRadius: 12, padding: 16, alignItems: 'center' },
  startBtnText: { color: '#fff', fontSize: 16, fontWeight: 'bold' },
  activeControls: { alignItems: 'center', gap: 12 },
  activeLabel:  { color: C.muted, fontSize: 14 },
  giveUpBtn:    { backgroundColor: '#2a1a1a', borderWidth: 1, borderColor: C.danger, borderRadius: 10, paddingHorizontal: 24, paddingVertical: 10 },
  giveUpText:   { color: C.danger, fontWeight: '600' },
  recentContainer: { marginTop: 24 },
  sessionRow:   { flexDirection: 'row', alignItems: 'center', backgroundColor: C.card, borderRadius: 10, padding: 12, marginBottom: 8 },
  sessionTitle: { color: C.text, fontSize: 14 },
  sessionSub:   { color: C.muted, fontSize: 11, marginTop: 2 },
  coinsEarned:  { color: '#FFD700', fontWeight: '600' },
});
