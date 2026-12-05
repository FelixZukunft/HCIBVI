/**
 * ClassSense phone app ("haptic belt"). One phone per trouser pocket: LEFT and RIGHT.
 * Opens straight into the last setup and reconnects automatically – no start button.
 */
import { StatusBar } from 'expo-status-bar';
import { useKeepAwake } from 'expo-keep-awake';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, StyleSheet, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import type { Pattern, Role } from '../shared/protocol';
import { buzz } from './src/haptics';
import { PhoneLink, type LinkState } from './src/link';
import { MainScreen, type LastCue } from './src/screens/MainScreen';
import { PocketMode } from './src/screens/PocketMode';
import { RoleScreen } from './src/screens/RoleScreen';
import { ScanScreen } from './src/screens/ScanScreen';
import { loadConfig, saveConfig, type PhoneConfig } from './src/storage';
import { C } from './src/theme';

/** Main screen untouched this long while connected → pocket mode starts by itself. */
const AUTO_POCKET_S = 20;
const TEST_MS: Record<Pattern, number> = { short: 400, long: 1200 };

type Stage = 'loading' | 'scan' | 'role' | 'main';

export default function App() {
  // P-3: the screen never sleeps while ClassSense is open (a sleeping iPhone drops the connection).
  useKeepAwake();

  const [stage, setStage] = useState<Stage>('loading');
  const [config, setConfig] = useState<PhoneConfig | null>(null);
  const [linkState, setLinkState] = useState<LinkState>('connecting');
  const [lastCue, setLastCue] = useState<LastCue | null>(null);
  const [pocket, setPocket] = useState(false);
  const [linkEpoch, setLinkEpoch] = useState(0);
  const linkRef = useRef<PhoneLink | null>(null);
  const lastTouch = useRef(Date.now());
  const [autoPocketIn, setAutoPocketIn] = useState<number | null>(null);

  // Restore the last setup.
  useEffect(() => {
    loadConfig().then((c) => {
      setConfig(c);
      setStage(!c ? 'scan' : c.role ? 'main' : 'role');
    });
  }, []);

  // Keep a link to the Mac while on the main screen.
  useEffect(() => {
    if (stage !== 'main' || !config?.role) return;
    const link = new PhoneLink(config.host, config.port, config.role, {
      onState: setLinkState,
      onCue: (cmd) => setLastCue({ pattern: cmd.pattern, at: Date.now(), test: false }),
    });
    linkRef.current = link;
    link.start();
    const sub = AppState.addEventListener('change', (s) => s === 'active' && link.nudge());
    return () => {
      sub.remove();
      link.stop();
      linkRef.current = null;
    };
  }, [stage, config, linkEpoch]);

  // Auto pocket mode after a quiet period on the main screen.
  useEffect(() => {
    if (stage !== 'main' || pocket || linkState !== 'connected') {
      setAutoPocketIn(null);
      return;
    }
    lastTouch.current = Date.now();
    const t = setInterval(() => {
      const left = Math.ceil(AUTO_POCKET_S - (Date.now() - lastTouch.current) / 1000);
      if (left <= 0) {
        setPocket(true);
        setAutoPocketIn(null);
      } else setAutoPocketIn(left <= 10 ? left : null);
    }, 500);
    return () => clearInterval(t);
  }, [stage, pocket, linkState]);

  const update = useCallback((c: PhoneConfig | null) => {
    setConfig(c);
    void saveConfig(c);
  }, []);

  const onTouch = () => {
    lastTouch.current = Date.now();
    if (autoPocketIn !== null) setAutoPocketIn(null);
  };

  let screen = null;
  if (stage === 'scan') {
    screen = (
      <ScanScreen
        onFound={(host, port) => {
          update({ host, port, role: config?.role ?? null });
          setStage('role');
        }}
      />
    );
  } else if (stage === 'role' && config) {
    screen = (
      <RoleScreen
        host={config.host}
        onBack={() => setStage('scan')}
        onChoose={(role: Role) => {
          update({ ...config, role });
          setLinkState('connecting');
          setStage('main');
        }}
      />
    );
  } else if (stage === 'main' && config?.role) {
    screen = (
      <MainScreen
        role={config.role}
        host={config.host}
        port={config.port}
        state={linkState}
        lastCue={lastCue}
        autoPocketIn={autoPocketIn}
        onTest={(p) => {
          buzz(TEST_MS[p]);
          setLastCue({ pattern: p, at: Date.now(), test: true });
        }}
        onPocket={() => setPocket(true)}
        onChangeRole={() => setStage('role')}
        onChangeMac={() => setStage('scan')}
        onReconnect={() => setLinkEpoch((e) => e + 1)}
      />
    );
  }

  return (
    <SafeAreaProvider>
      <View style={styles.root} onTouchStart={onTouch}>
        <StatusBar style="light" hidden={pocket} />
        {screen}
        {pocket && config?.role && <PocketMode role={config.role} state={linkState} onUnlock={() => setPocket(false)} />}
      </View>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: C.bg },
});
