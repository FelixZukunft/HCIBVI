import { useState } from 'react';
import { ROLES, type Role } from '../../../shared/protocol';
import type { LogEntry } from '../core/eventLog';
import type { Controller, Snapshot } from '../services/controller';
import { Download, Iphone } from './Icons';
import { SettingsPanel } from './SettingsPanel';

type Tab = 'phones' | 'log' | 'settings';

interface Props {
  controller: Controller;
  snap: Snapshot;
}

export function Sidebar({ controller, snap }: Props) {
  const [tab, setTab] = useState<Tab>(() => (localStorage.getItem('classsense.tab') as Tab) || 'phones');
  const choose = (t: Tab) => {
    setTab(t);
    localStorage.setItem('classsense.tab', t);
  };
  return (
    <aside className="sidebar" aria-label="Developer">
      <div className="segmented" role="tablist">
        {(['phones', 'log', 'settings'] as Tab[]).map((t) => (
          <button key={t} role="tab" aria-selected={tab === t} className={tab === t ? 'selected' : ''} onClick={() => choose(t)}>
            {t === 'phones' ? 'Phones' : t === 'log' ? 'Log' : 'Settings'}
          </button>
        ))}
      </div>
      <div className="sidebar-body">
        {tab === 'phones' && <PhonesPanel controller={controller} snap={snap} />}
        {tab === 'log' && <LogPanel controller={controller} snap={snap} />}
        {tab === 'settings' && <SettingsPanel controller={controller} snap={snap} />}
      </div>
    </aside>
  );
}

/* ───────────── Phones (UI-3) ───────────── */

function ago(t: number | null | undefined): string {
  if (!t) return '—';
  const s = Math.round((Date.now() - t) / 1000);
  if (s < 2) return 'just now';
  if (s < 60) return `${s} s ago`;
  return new Date(t).toLocaleTimeString();
}

function PhonesPanel({ controller, snap }: Props) {
  return (
    <div className="panel">
      {ROLES.map((r) => (
        <PhoneTile key={r} role={r} snap={snap} controller={controller} />
      ))}
      <div className="group">
        <div className="group-title">Manual cues</div>
        <div className="kbd-help">
          <div>
            <kbd>L</kbd> <kbd>C</kbd> <kbd>R</kbd> <span className="muted">short buzz left / both / right</span>
          </div>
          <div>
            <kbd>⇧</kbd> + <kbd>L</kbd> <kbd>C</kbd> <kbd>R</kbd> <span className="muted">long buzz</span>
          </div>
          <p className="muted small">Works with detection on or off – a fallback if lighting fails.</p>
        </div>
      </div>
      <div className="group">
        <div className="group-title">Status</div>
        <div className="kv">
          <span>Server</span>
          <span className={snap.serverConnected ? 'ok' : 'bad'}>{snap.serverConnected ? 'Connected' : 'Reconnecting…'}</span>
          <span>Detection</span>
          <span>
            {snap.detecting ? `${snap.fps} fps` : 'Paused'}
            {snap.delegate && ` · ${snap.delegate}`}
          </span>
          <span>People in view</span>
          <span>{snap.people}</span>
          <span>Last latency</span>
          <span>{snap.lastLatencyMs !== null ? `${snap.lastLatencyMs} ms` : '—'}</span>
        </div>
      </div>
    </div>
  );
}

function PhoneTile({ role, snap, controller }: { role: Role } & Props) {
  const p = snap.phones[role];
  const pulse = snap.pulse[role];
  return (
    <div className={`phone-tile ${p.online ? 'online' : 'offline'}`}>
      {pulse && <span key={pulse.at} className={`tile-pulse ${pulse.pattern}`} />}
      <div className="phone-tile-head">
        <Iphone size={22} />
        <div className="phone-tile-title">
          <strong>{role === 'LEFT' ? 'Left' : 'Right'}</strong>
          <span className="muted small">{p.online ? p.deviceName || 'iPhone' : 'Not connected'}</span>
        </div>
        <span className={`status-badge ${p.online ? 'ok' : 'bad'}`}>{p.online ? 'Online' : 'Offline'}</span>
      </div>
      <div className="phone-tile-meta muted small">
        Last cue:{' '}
        {p.lastCue ? (
          <>
            {p.lastCue.pattern} · {ago(p.lastCue.at)}
            {p.lastCue.latencyMs !== null ? ` · ack ${p.lastCue.latencyMs} ms` : p.lastCue.delivered === false ? ' · not delivered' : ''}
          </>
        ) : (
          '—'
        )}
      </div>
      <div className="btn-row">
        <button className="btn" onClick={() => controller.testCue(role, 'short')}>
          Test short
        </button>
        <button className="btn" onClick={() => controller.testCue(role, 'long')}>
          Test long
        </button>
      </div>
    </div>
  );
}

/* ───────────── Log (UI-4, L-1) ───────────── */

const KIND_LABEL: Record<LogEntry['kind'], string> = {
  raised: 'Raised',
  lowered: 'Lowered',
  lost: 'Left view',
  cue: 'Cue',
  dropped: 'Dropped',
  phone: 'Phone',
};

function LogPanel({ controller, snap }: Props) {
  return (
    <div className="panel log-panel">
      <div className="btn-row">
        <button className="btn primary" onClick={() => controller.exportCsv()} disabled={snap.logSize === 0}>
          <Download size={15} /> Export CSV
        </button>
        <button className="btn" onClick={() => controller.clearLog()} disabled={snap.logSize === 0}>
          Clear
        </button>
        <span className="muted small push">{snap.logSize} events</span>
      </div>
      <div className="log-table" role="table">
        <div className="log-row head" role="row">
          <span>Time</span>
          <span>Event</span>
          <span>ID</span>
          <span>Side</span>
          <span>Pattern</span>
          <span>Sent</span>
          <span>Ack</span>
        </div>
        {snap.log.length === 0 && <div className="empty muted">Raise a hand or press L / C / R.</div>}
        {snap.log.map((e) => (
          <div key={e.id} className={`log-row ${e.kind}`} role="row">
            <span className="mono">{new Date(e.time).toLocaleTimeString([], { hour12: false })}</span>
            <span>
              {e.kind === 'cue'
                ? `→ ${e.target === 'LEFT' ? 'Left' : 'Right'}`
                : e.kind === 'phone'
                  ? `${e.target === 'LEFT' ? 'Left' : 'Right'} ${e.note?.includes('connected') ? 'online' : 'offline'}`
                  : KIND_LABEL[e.kind]}
              {e.reason && e.reason !== 'raise' && <em className="muted"> {e.reason}</em>}
            </span>
            <span className="mono">{e.personIds.length ? e.personIds.join(',') : '—'}</span>
            <span>{e.side ? e.side[0] + e.side.slice(1).toLowerCase() : ''}</span>
            <span>{e.pattern ?? ''}</span>
            <span>{e.kind !== 'cue' ? '' : e.delivered === null ? '…' : e.delivered ? '✓' : '✕'}</span>
            <span className="mono">{e.latencyMs != null ? `${e.detectToAckMs ?? e.latencyMs} ms` : ''}</span>
          </div>
        ))}
      </div>
    </div>
  );
}
