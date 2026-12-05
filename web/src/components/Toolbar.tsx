import { ROLES, type Role } from '../../../shared/protocol';
import type { Snapshot } from '../services/controller';
import { HandRaised, Iphone, Pause, Play, QrCode, SidebarRight, SpeakerOff, SpeakerOn } from './Icons';

interface Props {
  snap: Snapshot;
  dev: boolean;
  onToggleDev: () => void;
  onToggleSound: () => void;
  onShowConnect: () => void;
  onToggleDetecting: () => void;
}

const ROLE_LABEL: Record<Role, string> = { LEFT: 'Left', RIGHT: 'Right' };

export function Toolbar({ snap, dev, onToggleDev, onToggleSound, onShowConnect, onToggleDetecting }: Props) {
  const sound = snap.settings.soundEnabled;
  return (
    <header className="toolbar">
      <div className="toolbar-title">
        <span className="app-icon">
          <HandRaised size={17} strokeWidth={2} />
        </span>
        <span>ClassSense</span>
      </div>

      <div className="toolbar-center" role="status" aria-label="Phones">
        {ROLES.map((r) => {
          const p = snap.phones[r];
          const pulse = snap.pulse[r];
          return (
            <button
              key={r}
              className={`phone-pill ${p.online ? 'online' : 'offline'}`}
              onClick={onShowConnect}
              title={p.online ? `${ROLE_LABEL[r]} phone connected` : `${ROLE_LABEL[r]} phone not connected – click to connect`}
            >
              <Iphone size={15} />
              <span className="phone-pill-label">{ROLE_LABEL[r]}</span>
              <span className="dot" />
              {pulse && <span key={pulse.at} className={`pill-pulse ${pulse.pattern}`} />}
            </button>
          );
        })}
      </div>

      <div className="toolbar-actions">
        {dev && (
          <button className="icon-btn" onClick={onToggleDetecting} title={snap.detecting ? 'Pause detection' : 'Resume detection'}>
            {snap.detecting ? <Pause size={18} /> : <Play size={18} />}
          </button>
        )}
        <button className="icon-btn" onClick={onShowConnect} title="Connect phones">
          <QrCode size={19} />
        </button>
        <button
          className={`icon-btn ${sound ? '' : 'muted'}`}
          onClick={onToggleSound}
          title={sound ? 'Sound on – click to mute' : 'Sound off – click to turn on'}
          aria-pressed={sound}
        >
          {sound ? <SpeakerOn size={19} /> : <SpeakerOff size={19} />}
        </button>
        <button className={`icon-btn ${dev ? 'active' : ''}`} onClick={onToggleDev} title="Developer mode" aria-pressed={dev}>
          <SidebarRight size={19} />
        </button>
      </div>
    </header>
  );
}
