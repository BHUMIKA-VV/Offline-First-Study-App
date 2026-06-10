import AsyncStorage from '@react-native-async-storage/async-storage';

// Namespace all storage by clientId so two browser tabs behave as separate devices
let CLIENT_ID = 'device_A';

export function setClientId(id: string) {
  CLIENT_ID = id;
}

export function getClientId(): string {
  return CLIENT_ID;
}

function key(k: string): string {
  return `alcovia:${CLIENT_ID}:${k}`;
}

export async function dbGet<T>(k: string): Promise<T | null> {
  const raw = await AsyncStorage.getItem(key(k));
  return raw ? (JSON.parse(raw) as T) : null;
}

export async function dbSet(k: string, value: unknown): Promise<void> {
  await AsyncStorage.setItem(key(k), JSON.stringify(value));
}

export async function dbRemove(k: string): Promise<void> {
  await AsyncStorage.removeItem(key(k));
}

// Logical clock — monotonically increasing integer, persisted per device
export async function nextClock(): Promise<number> {
  const current = (await dbGet<number>('logical_clock')) ?? 0;
  const next = current + 1;
  await dbSet('logical_clock', next);
  return next;
}

export async function advanceClock(remoteClock: number): Promise<void> {
  const current = (await dbGet<number>('logical_clock')) ?? 0;
  if (remoteClock > current) {
    await dbSet('logical_clock', remoteClock);
  }
}
