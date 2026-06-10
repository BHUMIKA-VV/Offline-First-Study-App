import { Tabs } from 'expo-router';
import { useAppStore } from '../../src/store/appStore';
import { View, Text, StyleSheet } from 'react-native';

const COLORS = { bg: '#0F0F23', tab: '#1A1A3E', accent: '#6C63FF', text: '#E0E0FF', muted: '#888' };

function getClientLabel(): string {
  if (typeof window === 'undefined') return 'Device A';
  return new URLSearchParams(window.location.search).get('client') === 'B' ? 'Device B' : 'Device A';
}

export default function TabLayout() {
  const isOnline = useAppStore(s => s.isOnline);
  const clientId = getClientLabel();

  return (
    <Tabs
      screenOptions={{
        headerStyle: { backgroundColor: COLORS.bg },
        headerTintColor: COLORS.text,
        tabBarStyle: { backgroundColor: COLORS.tab, borderTopColor: '#333' },
        tabBarActiveTintColor: COLORS.accent,
        tabBarInactiveTintColor: COLORS.muted,
        headerRight: () => (
          <View style={styles.headerRight}>
            <View style={[styles.dot, { backgroundColor: isOnline ? '#4CAF50' : '#F44336' }]} />
            <Text style={styles.clientTag}>{clientId}</Text>
          </View>
        ),
      }}
    >
      <Tabs.Screen name="index"    options={{ title: 'Home',     tabBarLabel: 'Home',    tabBarIcon: ({ color }) => <Text style={{ color, fontSize: 18 }}>🏠</Text> }} />
      <Tabs.Screen name="focus"    options={{ title: 'Focus',    tabBarLabel: 'Focus',   tabBarIcon: ({ color }) => <Text style={{ color, fontSize: 18 }}>⏱️</Text> }} />
      <Tabs.Screen name="syllabus" options={{ title: 'Syllabus', tabBarLabel: 'Syllabus',tabBarIcon: ({ color }) => <Text style={{ color, fontSize: 18 }}>📚</Text> }} />
      <Tabs.Screen name="dev"      options={{ title: 'Dev Panel',tabBarLabel: 'Dev',     tabBarIcon: ({ color }) => <Text style={{ color, fontSize: 18 }}>🛠️</Text> }} />
    </Tabs>
  );
}

const styles = StyleSheet.create({
  headerRight: { flexDirection: 'row', alignItems: 'center', marginRight: 16, gap: 6 },
  dot: { width: 8, height: 8, borderRadius: 4 },
  clientTag: { color: '#aaa', fontSize: 12 },
});
