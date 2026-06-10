import { useEffect } from 'react';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useAppStore } from '../src/store/appStore';
import { setClientId } from '../src/db/localDb';

// CLIENT_ID is set via URL param ?client=A or ?client=B
// This lets two browser tabs act as separate devices
function getClientIdFromUrl(): string {
  if (typeof window === 'undefined') return 'device_A';
  const params = new URLSearchParams(window.location.search);
  return params.get('client') === 'B' ? 'device_B' : 'device_A';
}

export default function RootLayout() {
  const loadLocalState = useAppStore(s => s.loadLocalState);
  const sync = useAppStore(s => s.sync);

  useEffect(() => {
    const clientId = getClientIdFromUrl();
    setClientId(clientId);
    loadLocalState().then(() => sync());
  }, []);

  return (
    <>
      <StatusBar style="light" />
      <Stack screenOptions={{ headerShown: false }} />
    </>
  );
}
