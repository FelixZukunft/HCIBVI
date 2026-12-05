import AsyncStorage from '@react-native-async-storage/async-storage';
import type { Role } from '../../shared/protocol';

export interface PhoneConfig {
  host: string;
  port: number;
  role: Role | null;
}

const KEY = 'classsense.phone.v1';

export async function loadConfig(): Promise<PhoneConfig | null> {
  try {
    const raw = await AsyncStorage.getItem(KEY);
    if (!raw) return null;
    const c = JSON.parse(raw) as PhoneConfig;
    return typeof c.host === 'string' && typeof c.port === 'number' ? c : null;
  } catch {
    return null;
  }
}

export async function saveConfig(c: PhoneConfig | null): Promise<void> {
  try {
    if (c) await AsyncStorage.setItem(KEY, JSON.stringify(c));
    else await AsyncStorage.removeItem(KEY);
  } catch {
    /* not persisted – the phone just asks again next time */
  }
}
