/**
 * Orchestrates camera → pose detection → pipeline → cues (phones + sound) → log.
 * Lives outside React; components read a throttled snapshot via useSyncExternalStore.
 */
import {
  ROLES,
  type PhoneInfo,
  type Pattern,
  type Role,
  type ServerInfo,
  type ServerToDashboard,
  type Side,
} from '../../../shared/protocol';
import { AutoCenter } from '../core/autoCenter';
import type { Cue } from '../core/cueEngine';
import { applyAck, toCsv, type LogEntry } from '../core/eventLog';
import type { Point } from '../core/handRaise';
import { cueConfig, Pipeline, type DetectionEvent, type PersonState } from '../core/pipeline';
import { DEFAULT_SETTINGS, loadSettings, saveSettings, type Settings } from '../core/settings';
import { describeCameraError, listCameras, openCamera, stopStream } from './camera';
import { drawOverlay } from './overlay';
import { PoseDetector } from './pose';
import { DashboardSocket } from './socket';
import { TonePlayer } from './sound';

export type Status = 'starting' | 'loading-model' | 'running' | 'camera-error' | 'model-error';

export interface PhoneView extends PhoneInfo {
  lastCue: { pattern: Pattern; at: number; latencyMs: number | null; delivered: boolean | null } | null;
}

export interface Snapshot {
  status: Status;
  error: string | null;
  detecting: boolean;
  handsUp: number;
  people: number;
  fps: number;
  delegate: 'GPU' | 'CPU' | null;
  lastLatencyMs: number | null;
  serverConnected: boolean;
  phones: Record<Role, PhoneView>;
  log: LogEntry[];
  logSize: number;
  settings: Settings;
  cameras: { id: string; label: string }[];
  audioBlocked: boolean;
  info: ServerInfo | null;
  /** Last cue per phone for a short visual pulse in the UI. */
  pulse: Record<Role, { at: number; pattern: Pattern } | null>;
}

const LOG_CAP = 20000;
const LOG_VIEW = 250;

const emptyPhone = (role: Role): PhoneView => ({ role, online: false, lastSeen: null, connectedAt: null, lastCue: null });

export class Controller {
  readonly video: HTMLVideoElement;
  private canvas: HTMLCanvasElement | null = null;
  private settings: Settings = loadSettings();
  private pipeline = new Pipeline();
  private autoCenter = new AutoCenter();
  private detector: PoseDetector | null = null;
  private stream: MediaStream | null = null;
  private socket: DashboardSocket;
  private tones: TonePlayer;
  private ticker: Worker | null = null;
  private log: LogEntry[] = [];
  private logSeq = 1;
  private lastVideoTime = -1;
  private persons: PersonState[] = [];
  private frameTimes: number[] = [];
  private lastEmit = 0;
  private dirty = false;
  private listeners = new Set<() => void>();
  private snap: Snapshot;
  private started = false;
  private modelLoading: Promise<void> | null = null;

  constructor() {
    this.video = document.createElement('video');
    this.video.muted = true;
    this.video.playsInline = true;
    this.video.autoplay = true;
    this.video.className = 'stage-video';

    this.tones = new TonePlayer(() => this.markDirty(true));
    this.socket = new DashboardSocket(
      (m) => this.onServer(m),
      (connected) => {
        this.patch({ serverConnected: connected });
        if (!connected) this.patch({ phones: this.mapPhones((p) => ({ ...p, online: false })) });
      },
    );

    this.snap = {
      status: 'starting',
      error: null,
      detecting: true,
      handsUp: 0,
      people: 0,
      fps: 0,
      delegate: null,
      lastLatencyMs: null,
      serverConnected: false,
      phones: { LEFT: emptyPhone('LEFT'), RIGHT: emptyPhone('RIGHT') },
      log: [],
      logSize: 0,
      settings: this.settings,
      cameras: [],
      audioBlocked: true,
      info: null,
      pulse: { LEFT: null, RIGHT: null },
    };
  }

  /* ───────── store API (useSyncExternalStore) ───────── */

  subscribe = (fn: () => void) => {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  };

  getSnapshot = () => this.snap;

  private patch(p: Partial<Snapshot>) {
    this.snap = { ...this.snap, ...p };
    this.listeners.forEach((l) => l());
  }

  private markDirty(now = false) {
    this.dirty = true;
    if (now) this.flush();
  }

  private flush() {
    if (!this.dirty) return;
    this.dirty = false;
    this.lastEmit = performance.now();
    this.patch({
      log: this.log.slice(-LOG_VIEW).reverse(),
      logSize: this.log.length,
      audioBlocked: this.tones.blocked,
    });
  }

  /* ───────── lifecycle ───────── */

  /** Starts everything immediately – no start button (minimal-burden requirement). */
  start(): void {
    if (this.started) return;
    this.started = true;
    this.socket.connect();
    void this.refreshInfo();
    setInterval(() => void this.refreshInfo(), 10_000);

    // Audio may only start after a user gesture: unlock on the first click / key press.
    const unlock = () => {
      this.tones.unlock();
      setTimeout(() => this.markDirty(true), 50);
    };
    window.addEventListener('pointerdown', unlock);
    window.addEventListener('keydown', unlock);
    this.tones.unlock();

    // A worker-driven tick keeps detection running when the window is in the background
    // (main-thread timers and rAF are throttled there).
    // Backpressure: the worker only sends the next tick after the page finished the previous one,
    // so a slow frame can never flood the main thread with queued ticks.
    const src = 'let busy=false;onmessage=()=>{busy=false};setInterval(()=>{if(!busy){busy=true;postMessage(0)}},15)';
    this.ticker = new Worker(URL.createObjectURL(new Blob([src], { type: 'text/javascript' })));
    this.ticker.onmessage = () => {
      try {
        this.tick();
      } finally {
        this.ticker?.postMessage(0);
      }
    };

    // A camera plugged in (or unplugged) while the page is open shows up in Settings right away.
    navigator.mediaDevices?.addEventListener('devicechange', () => {
      void listCameras().then((cameras) => this.patch({ cameras }));
    });

    void this.startCamera();
    void this.loadModel();
  }

  async startCamera(): Promise<void> {
    stopStream(this.stream);
    this.stream = null;
    this.patch({ status: this.snap.status === 'model-error' ? 'model-error' : 'starting', error: null });
    try {
      this.stream = await openCamera(this.settings.cameraId);
      this.autoCenter.reset(); // another camera sees the class from another angle
      this.video.srcObject = this.stream;
      await this.video.play().catch(() => {});
      this.lastVideoTime = -1;
      this.patch({ cameras: await listCameras() });
      this.lostAll();
      if (this.detector) this.patch({ status: 'running' });
      else this.patch({ status: 'loading-model' });
    } catch (err) {
      this.patch({ status: 'camera-error', error: describeCameraError(err) });
    }
  }

  private loadModel(): Promise<void> {
    if (this.modelLoading) return this.modelLoading;
    this.modelLoading = (async () => {
      const old = this.detector;
      this.detector = null;
      old?.close();
      if (this.snap.status !== 'camera-error') this.patch({ status: 'loading-model' });
      try {
        this.detector = await PoseDetector.create(this.settings.model);
        this.patch({ delegate: this.detector.delegate });
        if (this.stream) this.patch({ status: 'running' });
      } catch (err) {
        console.error(err);
        this.patch({ status: 'model-error', error: 'The detection model could not be loaded.' });
      } finally {
        this.modelLoading = null;
      }
    })();
    return this.modelLoading;
  }

  setCanvas(c: HTMLCanvasElement | null): void {
    this.canvas = c;
  }

  /* ───────── frame loop ───────── */

  private tick() {
    const now = Date.now();
    const v = this.video;
    if (this.snap.detecting && this.detector && v.readyState >= 2 && v.currentTime !== this.lastVideoTime) {
      this.lastVideoTime = v.currentTime;
      let poses: Point[][];
      try {
        poses = this.detector.detect(v, performance.now());
      } catch (err) {
        console.warn('detection failed for a frame', err);
        poses = [];
      }
      const aspect = v.videoWidth && v.videoHeight ? v.videoWidth / v.videoHeight : 16 / 9;
      const r = this.pipeline.process(poses, now, this.settings, aspect);
      this.persons = r.persons;
      if (this.settings.autoCenter) {
        const x = this.autoCenter.update(r.persons.map((p) => p.anchor.x), r.raisedCount > 0, this.settings.splitX, now);
        if (x !== null) this.updateSettings({ splitX: x });
      }
      this.handleEvents(r.events);
      r.cues.forEach((c) => this.dispatch(c));
      r.dropped.forEach((d) =>
        this.addLog({ time: d.at, kind: 'dropped', personIds: d.personIds, side: null, target: d.target, note: 'merged cue dropped – hands already lowered' }),
      );
      this.frameTimes.push(performance.now());
      if (r.raisedCount !== this.snap.handsUp || r.persons.length !== this.snap.people) {
        this.patch({ handsUp: r.raisedCount, people: r.persons.length });
      }
      if (!document.hidden) this.draw();
    } else {
      // No new frame (camera paused / detection off): still flush merged cues and reminders.
      const r = this.pipeline.idleTick(now, this.settings);
      r.cues.forEach((c) => this.dispatch(c));
    }

    const t = performance.now();
    while (this.frameTimes.length && t - this.frameTimes[0] > 1000) this.frameTimes.shift();
    if (t - this.lastEmit > 125) {
      const fps = this.snap.detecting ? this.frameTimes.length : 0;
      if (fps !== this.snap.fps) this.patch({ fps });
      this.flush();
      this.lastEmit = t;
    }
  }

  draw() {
    const c = this.canvas;
    if (!c) return;
    const rect = c.getBoundingClientRect();
    const dpr = window.devicePixelRatio || 1;
    const w = Math.round(rect.width * dpr);
    const h = Math.round(rect.height * dpr);
    if (c.width !== w || c.height !== h) {
      c.width = w;
      c.height = h;
    }
    const s = this.settings;
    drawOverlay(c, this.snap.detecting ? this.persons : [], { mirror: s.mirror, showSkeleton: s.showSkeleton, showBoxes: s.showBoxes });
  }

  private handleEvents(events: DetectionEvent[]) {
    for (const e of events) {
      this.addLog({ time: e.at, kind: e.kind, personIds: [e.personId], side: e.side });
    }
  }

  private lostAll() {
    this.handleEvents(this.pipeline.reset(Date.now()));
    this.persons = [];
    this.patch({ handsUp: 0, people: 0 });
  }

  /* ───────── cues ───────── */

  private dispatch(cue: Cue) {
    const sent = this.socket.send({
      type: 'cue',
      cueId: cue.cueId,
      target: cue.target,
      pattern: cue.pattern,
      durationMs: cue.durationMs,
    });
    this.addLog({
      time: cue.at,
      kind: 'cue',
      personIds: cue.personIds,
      side: cue.side,
      cueId: cue.cueId,
      target: cue.target,
      pattern: cue.pattern,
      reason: cue.reason,
      durationMs: cue.durationMs,
      detectedAt: cue.detectedAt,
      delivered: sent ? null : false,
      ackAt: null,
      latencyMs: null,
      detectToAckMs: null,
      note: sent ? undefined : 'server not connected',
    });
    if (this.settings.soundEnabled) this.tones.play(cue.target, cue.durationMs, this.settings.volume);
    const phones = { ...this.snap.phones };
    phones[cue.target] = {
      ...phones[cue.target],
      lastCue: { pattern: cue.pattern, at: cue.at, latencyMs: null, delivered: sent ? null : false },
    };
    this.patch({ phones, pulse: { ...this.snap.pulse, [cue.target]: { at: cue.at, pattern: cue.pattern } } });
    this.markDirty(true);
  }

  /** M-1 keyboard cue (L / C / R, Shift = long). Works with detection on or off. */
  manualCue(side: Side, pattern: Pattern): void {
    this.pipeline.engine.manual(side, pattern, Date.now(), cueConfig(this.settings)).forEach((c) => this.dispatch(c));
  }

  /** UI-3 test buttons on the phone tiles. */
  testCue(role: Role, pattern: Pattern): void {
    this.pipeline.engine.manual(role, pattern, Date.now(), cueConfig(this.settings), 'test').forEach((c) => this.dispatch(c));
  }

  private onServer(m: ServerToDashboard) {
    if (m.type === 'phones') {
      for (const r of ROLES) {
        const was = this.snap.phones[r].online;
        const now = m.phones[r].online;
        if (was !== now) {
          this.addLog({ time: Date.now(), kind: 'phone', personIds: [], side: null, target: r, note: now ? 'phone connected' : 'phone offline' });
        }
      }
      this.patch({ phones: this.mapPhones((p) => ({ ...p, ...m.phones[p.role] })) });
      this.markDirty(true);
      return;
    }
    if (m.type === 'cue-result') {
      this.updateCueEntry(m.cueId, (e) => ({
        ...e,
        delivered: m.delivered,
        note: m.delivered ? e.note : `${m.target} phone offline`,
      }));
      return;
    }
    if (m.type === 'ack') {
      const ackAt = Date.now();
      const updated = this.updateCueEntry(m.cueId, (e) => applyAck({ ...e, delivered: true }, ackAt));
      if (updated) {
        const latency = updated.detectToAckMs ?? updated.latencyMs ?? null;
        const phones = { ...this.snap.phones };
        const lc = phones[m.role].lastCue;
        if (lc && lc.at === updated.time) phones[m.role] = { ...phones[m.role], lastCue: { ...lc, latencyMs: updated.latencyMs ?? null, delivered: true } };
        this.patch({ lastLatencyMs: latency, phones });
      }
    }
  }

  private updateCueEntry(cueId: string, fn: (e: LogEntry) => LogEntry): LogEntry | null {
    for (let i = this.log.length - 1; i >= 0 && i >= this.log.length - 2000; i--) {
      if (this.log[i].cueId === cueId) {
        this.log[i] = fn(this.log[i]);
        this.markDirty(true);
        return this.log[i];
      }
    }
    return null;
  }

  private mapPhones(fn: (p: PhoneView) => PhoneView): Record<Role, PhoneView> {
    const out = {} as Record<Role, PhoneView>;
    for (const r of ROLES) out[r] = fn(this.snap.phones[r]);
    return out;
  }

  /* ───────── log ───────── */

  private addLog(e: Omit<LogEntry, 'id'>) {
    this.log.push({ id: this.logSeq++, ...e });
    if (this.log.length > LOG_CAP) this.log.splice(0, this.log.length - LOG_CAP);
    this.markDirty();
  }

  clearLog(): void {
    this.log = [];
    this.markDirty(true);
  }

  exportCsv(): void {
    const blob = new Blob([toCsv(this.log)], { type: 'text/csv;charset=utf-8' });
    const a = document.createElement('a');
    const stamp = new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-');
    a.href = URL.createObjectURL(blob);
    a.download = `classsense-log-${stamp}.csv`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }

  /* ───────── settings & toggles ───────── */

  updateSettings(p: Partial<Settings>): void {
    const prev = this.settings;
    this.settings = { ...prev, ...p };
    saveSettings(this.settings);
    this.patch({ settings: this.settings });
    if (p.model && p.model !== prev.model) void this.loadModel();
    if ('cameraId' in p && p.cameraId !== prev.cameraId) void this.startCamera();
    if (!document.hidden) this.draw();
  }

  resetSettings(): void {
    const keep = { cameraId: this.settings.cameraId };
    this.updateSettings({ ...DEFAULT_SETTINGS, ...keep });
  }

  setDetecting(on: boolean): void {
    if (!on) this.lostAll();
    this.patch({ detecting: on, fps: 0 });
    this.draw();
  }

  enableAudio(): void {
    this.tones.unlock();
    setTimeout(() => this.markDirty(true), 50);
  }

  private async refreshInfo() {
    try {
      const r = await fetch('/api/info', { cache: 'no-store' });
      if (r.ok) {
        const info = (await r.json()) as ServerInfo;
        if (JSON.stringify(info) !== JSON.stringify(this.snap.info)) this.patch({ info });
      }
    } catch {
      /* server restarting */
    }
  }
}
