import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import type { Pattern, Side } from '../../shared/protocol';
import { Sidebar } from './components/Sidebar';
import { Stage } from './components/Stage';
import { Toolbar } from './components/Toolbar';
import { Controller } from './services/controller';

const controller = new Controller();
const DEV_KEY = 'classsense.dev';

const KEY_SIDE: Record<string, Side> = { KeyL: 'LEFT', KeyC: 'CENTER', KeyR: 'RIGHT' };

export function App() {
  const snap = useSyncExternalStore(controller.subscribe, controller.getSnapshot);
  const [dev, setDev] = useState(() => localStorage.getItem(DEV_KEY) === '1');
  const [connectOpen, setConnectOpen] = useState(true);
  const bothOnline = snap.phones.LEFT.online && snap.phones.RIGHT.online;
  const wasBothOnline = useRef(false);

  // Starts camera + detection immediately: no start button.
  useEffect(() => controller.start(), []);

  // The connect card closes by itself once both phones are in.
  useEffect(() => {
    if (bothOnline && !wasBothOnline.current) setConnectOpen(false);
    wasBothOnline.current = bothOnline;
  }, [bothOnline]);

  // M-1: Wizard-of-Oz keyboard cues.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey || e.repeat) return;
      const el = e.target as HTMLElement;
      if (el.closest('input, select, textarea, [contenteditable]')) return;
      const side = KEY_SIDE[e.code];
      if (!side) return;
      e.preventDefault();
      const pattern: Pattern = e.shiftKey ? 'long' : 'short';
      controller.manualCue(side, pattern);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const toggleDev = () => {
    setDev((d) => {
      localStorage.setItem(DEV_KEY, d ? '0' : '1');
      return !d;
    });
  };

  return (
    <div className={`app ${dev ? 'dev' : ''}`}>
      <Toolbar
        snap={snap}
        dev={dev}
        onToggleDev={toggleDev}
        onToggleSound={() => controller.updateSettings({ soundEnabled: !snap.settings.soundEnabled })}
        onShowConnect={() => setConnectOpen((o) => !o)}
        onToggleDetecting={() => controller.setDetecting(!snap.detecting)}
      />
      <main className="main">
        <Stage controller={controller} snap={snap} showConnect={connectOpen} onCloseConnect={() => setConnectOpen(false)} />
        {dev && <Sidebar controller={controller} snap={snap} />}
      </main>
    </div>
  );
}
