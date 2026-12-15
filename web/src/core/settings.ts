/** All tunable parameters (UI-5). Persisted in localStorage. */
export interface Settings {
  // D-2 raised-hand classification
  /** Wrist must be above its shoulder by this fraction of torso height. */
  raiseMargin: number;
  /** Wrist must stay above for this long before "raised". */
  raiseHoldMs: number;
  /** Wrist must stay below for this long before "lowered". */
  lowerHoldMs: number;

  // D-4 side assignment (fractions of image width, unmirrored camera coordinates)
  splitX: number;
  centerBand: number;
  swapSides: boolean;
  /** Move the split line to the middle of the class by itself. Moving it by hand turns this off. */
  autoCenter: boolean;

  // V-3 patterns
  shortMs: number;
  longMs: number;

  // V-4 cooldown
  cooldownMs: number;

  // V-5 reminder
  reminderEnabled: boolean;
  reminderSec: number;

  // S-1 sound
  soundEnabled: boolean;
  volume: number;

  // UI-1 / UI-7 display only
  mirror: boolean;
  showSkeleton: boolean;
  showBoxes: boolean;
  showZones: boolean;

  // Detection engine
  model: 'lite' | 'full';
  cameraId: string | null;
}

export const DEFAULT_SETTINGS: Settings = {
  raiseMargin: 0.1,
  raiseHoldMs: 500,
  lowerHoldMs: 800,
  splitX: 0.5,
  centerBand: 0.2,
  swapSides: false,
  autoCenter: true,
  shortMs: 400,
  longMs: 1200,
  cooldownMs: 2000,
  reminderEnabled: false,
  reminderSec: 10,
  soundEnabled: true,
  volume: 0.6,
  mirror: false,
  showSkeleton: true,
  showBoxes: true,
  showZones: true,
  model: 'full',
  cameraId: null,
};

const KEY = 'classsense.settings.v1';

export function loadSettings(storage: Pick<Storage, 'getItem'> | undefined = globalThis.localStorage): Settings {
  try {
    const raw = storage?.getItem(KEY);
    if (!raw) return { ...DEFAULT_SETTINGS };
    const parsed = JSON.parse(raw) as Partial<Settings>;
    const merged = { ...DEFAULT_SETTINGS };
    for (const k of Object.keys(DEFAULT_SETTINGS) as (keyof Settings)[]) {
      const v = parsed[k];
      const d = DEFAULT_SETTINGS[k];
      if (v !== undefined && (typeof v === typeof d || (k === 'cameraId' && (v === null || typeof v === 'string')))) {
        (merged as Record<string, unknown>)[k] = v;
      }
    }
    return merged;
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

export function saveSettings(s: Settings, storage: Pick<Storage, 'setItem'> | undefined = globalThis.localStorage): void {
  try {
    storage?.setItem(KEY, JSON.stringify(s));
  } catch {
    /* storage full or disabled: settings just are not persisted */
  }
}

export function clamp(v: number, lo: number, hi: number): number {
  return Math.min(hi, Math.max(lo, v));
}
