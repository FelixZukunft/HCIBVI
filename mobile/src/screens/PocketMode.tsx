/**
 * P-3: pocket mode – black screen at minimum brightness, every touch ignored.
 * Unlock only with a 3-second long-press, so pocket touches do nothing.
 */
import * as Brightness from 'expo-brightness';
import { useEffect, useRef, useState } from 'react';
import { Animated, Easing, Pressable, StyleSheet, Text, View } from 'react-native';
import type { Role } from '../../../shared/protocol';
import type { LinkState } from '../link';

export const UNLOCK_MS = 3000;

interface Props {
  role: Role;
  state: LinkState;
  onUnlock: () => void;
}

export function PocketMode({ role, state, onUnlock }: Props) {
  const progress = useRef(new Animated.Value(0)).current;
  const [holding, setHolding] = useState(false);

  // Dim the screen while in pocket mode, restore afterwards.
  useEffect(() => {
    let previous: number | null = null;
    let cancelled = false;
    (async () => {
      try {
        previous = await Brightness.getBrightnessAsync();
        if (!cancelled) await Brightness.setBrightnessAsync(0.01);
      } catch {
        /* brightness not available – the black screen still hides everything */
      }
    })();
    return () => {
      cancelled = true;
      if (previous !== null) Brightness.setBrightnessAsync(previous).catch(() => {});
    };
  }, []);

  const pressIn = () => {
    setHolding(true);
    progress.setValue(0);
    Animated.timing(progress, { toValue: 1, duration: UNLOCK_MS, easing: Easing.linear, useNativeDriver: false }).start();
  };
  const pressOut = () => {
    setHolding(false);
    progress.stopAnimation();
    progress.setValue(0);
  };

  const ok = state === 'connected';

  return (
    <Pressable
      style={styles.root}
      onPressIn={pressIn}
      onPressOut={pressOut}
      onLongPress={onUnlock}
      delayLongPress={UNLOCK_MS}
      accessibilityLabel="Pocket mode. Touch and hold for three seconds to unlock."
      accessibilityRole="button"
    >
      <View style={styles.center} pointerEvents="none">
        <Text style={[styles.status, !ok && styles.bad]}>
          {role} · {ok ? 'connected' : 'not connected'}
        </Text>
        <Text style={styles.hint}>{holding ? 'Keep holding…' : 'Hold 3 s to unlock'}</Text>
        <View style={styles.track}>
          <Animated.View
            style={[styles.bar, { width: progress.interpolate({ inputRange: [0, 1], outputRange: ['0%', '100%'] }) }]}
          />
        </View>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  root: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: '#000', zIndex: 100 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'flex-end', paddingBottom: 80, gap: 10 },
  status: { color: '#3a3a3c', fontSize: 15, fontWeight: '600', letterSpacing: 0.5 },
  bad: { color: '#5c1f1c' },
  hint: { color: '#2c2c2e', fontSize: 14 },
  track: { width: 140, height: 4, borderRadius: 2, backgroundColor: '#111', overflow: 'hidden' },
  bar: { height: 4, backgroundColor: '#3a3a3c' },
});
