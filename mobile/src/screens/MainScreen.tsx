/** P-4: large status (role, connection, last cue), test buzz, pocket mode. */
import { SymbolView } from 'expo-symbols';
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { Pattern, Role } from '../../../shared/protocol';
import type { LinkState } from '../link';
import { C, R } from '../theme';

export interface LastCue {
  pattern: Pattern;
  at: number;
  test: boolean;
}

interface Props {
  role: Role;
  host: string;
  port: number;
  state: LinkState;
  lastCue: LastCue | null;
  autoPocketIn: number | null;
  onTest: (p: Pattern) => void;
  onPocket: () => void;
  onChangeRole: () => void;
  onChangeMac: () => void;
  onReconnect: () => void;
}

function useNow(ms: number) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), ms);
    return () => clearInterval(t);
  }, [ms]);
  return now;
}

function ago(t: number, now: number) {
  const s = Math.max(0, Math.round((now - t) / 1000));
  if (s < 3) return 'just now';
  if (s < 60) return `${s} s ago`;
  const m = Math.floor(s / 60);
  return m < 60 ? `${m} min ago` : new Date(t).toLocaleTimeString();
}

const STATUS: Record<LinkState, { text: string; color: string }> = {
  connected: { text: 'Connected', color: C.green },
  connecting: { text: 'Connecting…', color: C.orange },
  disconnected: { text: 'Not connected – retrying', color: C.red },
  replaced: { text: 'Another phone took this side', color: C.red },
};

export function MainScreen(p: Props) {
  const insets = useSafeAreaInsets();
  const now = useNow(1000);
  const st = STATUS[p.state];

  return (
    <View style={[styles.root, { paddingTop: insets.top + 8, paddingBottom: insets.bottom + 12 }]}>
      <View style={styles.header}>
        <SymbolView name="hand.raised.fill" size={20} tintColor={C.blue} />
        <Text style={styles.brand}>ClassSense</Text>
      </View>

      <View style={styles.hero}>
        <Text style={styles.role} accessibilityRole="header">
          {p.role}
        </Text>
        <Text style={styles.pocket}>{p.role === 'LEFT' ? 'Left pocket' : 'Right pocket'}</Text>
        <View style={[styles.status, { backgroundColor: st.color + '26' }]} accessibilityLiveRegion="polite">
          <View style={[styles.dot, { backgroundColor: st.color }]} />
          <Text style={[styles.statusText, { color: st.color }]}>{st.text}</Text>
        </View>
        {p.state === 'replaced' && (
          <Pressable onPress={p.onReconnect} style={styles.inlineLink}>
            <Text style={styles.linkText}>Take Over Again</Text>
          </Pressable>
        )}
      </View>

      <View style={styles.card}>
        <Text style={styles.cardLabel}>Last cue</Text>
        <Text style={styles.cardValue}>
          {p.lastCue ? `${p.lastCue.pattern === 'long' ? 'Long' : 'Short'}${p.lastCue.test ? ' (test)' : ''} · ${ago(p.lastCue.at, now)}` : 'None yet'}
        </Text>
      </View>

      <View style={styles.row}>
        <Pressable style={({ pressed }) => [styles.secondary, pressed && styles.pressed]} onPress={() => p.onTest('short')} accessibilityRole="button">
          <Text style={styles.secondaryText}>Test Short</Text>
        </Pressable>
        <Pressable style={({ pressed }) => [styles.secondary, pressed && styles.pressed]} onPress={() => p.onTest('long')} accessibilityRole="button">
          <Text style={styles.secondaryText}>Test Long</Text>
        </Pressable>
      </View>

      <Pressable style={({ pressed }) => [styles.primary, pressed && { opacity: 0.85 }]} onPress={p.onPocket} accessibilityRole="button">
        <SymbolView name="lock.fill" size={22} tintColor="#fff" />
        <Text style={styles.primaryText}>Pocket Mode</Text>
      </Pressable>
      <Text style={styles.hint}>
        {p.autoPocketIn !== null ? `Starts by itself in ${p.autoPocketIn} s` : 'Screen goes dark, touches are ignored'}
      </Text>

      <View style={styles.footer}>
        <Pressable onPress={p.onChangeRole} hitSlop={10}>
          <Text style={styles.linkText}>Change Side</Text>
        </Pressable>
        <Text style={styles.muted}>
          {p.host}:{p.port}
        </Text>
        <Pressable onPress={p.onChangeMac} hitSlop={10}>
          <Text style={styles.linkText}>Change Mac</Text>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: C.bg, paddingHorizontal: 20 },
  header: { flexDirection: 'row', alignItems: 'center', gap: 8, justifyContent: 'center' },
  brand: { color: C.label2, fontSize: 17, fontWeight: '600' },
  hero: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 10 },
  role: { color: C.label, fontSize: 88, fontWeight: '800', letterSpacing: 1 },
  pocket: { color: C.label2, fontSize: 20, marginTop: -6 },
  status: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 18, paddingVertical: 10, borderRadius: 24, marginTop: 14 },
  dot: { width: 12, height: 12, borderRadius: 6 },
  statusText: { fontSize: 20, fontWeight: '600' },
  inlineLink: { padding: 8 },
  card: { backgroundColor: C.card, borderRadius: R.card, padding: 18, marginBottom: 14 },
  cardLabel: { color: C.label2, fontSize: 15 },
  cardValue: { color: C.label, fontSize: 24, fontWeight: '600', marginTop: 4 },
  row: { flexDirection: 'row', gap: 12, marginBottom: 12 },
  secondary: { flex: 1, height: 56, borderRadius: R.button, backgroundColor: C.card2, alignItems: 'center', justifyContent: 'center' },
  secondaryText: { color: C.blue, fontSize: 19, fontWeight: '600' },
  pressed: { opacity: 0.7 },
  primary: { height: 64, borderRadius: R.button, backgroundColor: C.blue, flexDirection: 'row', gap: 10, alignItems: 'center', justifyContent: 'center' },
  primaryText: { color: '#fff', fontSize: 21, fontWeight: '700' },
  hint: { color: C.label2, fontSize: 15, textAlign: 'center', marginTop: 8 },
  footer: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 18 },
  linkText: { color: C.blue, fontSize: 16 },
  muted: { color: C.label3, fontSize: 13 },
});
