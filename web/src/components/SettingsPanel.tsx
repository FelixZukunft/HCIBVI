/** UI-5 / UI-1 / UI-7: all thresholds and display toggles, persisted in localStorage. */
import type { ReactNode } from 'react';
import type { Settings } from '../core/settings';
import type { Controller, Snapshot } from '../services/controller';

interface Props {
  controller: Controller;
  snap: Snapshot;
}

export function SettingsPanel({ controller, snap }: Props) {
  const s = snap.settings;
  const set = (p: Partial<Settings>) => controller.updateSettings(p);

  return (
    <div className="panel settings">
      <Group title="Display">
        <Toggle label="Skeleton" value={s.showSkeleton} onChange={(v) => set({ showSkeleton: v })} />
        <Toggle label="Person boxes" value={s.showBoxes} onChange={(v) => set({ showBoxes: v })} />
        <Toggle label="Split line & center band" value={s.showZones} onChange={(v) => set({ showZones: v })} />
        <Toggle label="Mirror image" hint="Display only – never changes left/right" value={s.mirror} onChange={(v) => set({ mirror: v })} />
      </Group>

      <Group title="Raised hand">
        <Slider label="Margin above shoulder" value={s.raiseMargin * 100} min={0} max={50} step={1} unit="% torso" onChange={(v) => set({ raiseMargin: v / 100 })} />
        <Slider label="Hold to count as raised" value={s.raiseHoldMs} min={0} max={2000} step={50} unit="ms" onChange={(v) => set({ raiseHoldMs: v })} />
        <Slider label="Hold to count as lowered" value={s.lowerHoldMs} min={0} max={3000} step={50} unit="ms" onChange={(v) => set({ lowerHoldMs: v })} />
      </Group>

      <Group title="Sides">
        <Toggle
          label="Auto-center split line"
          hint="Puts the line in the middle of the class. Moving it by hand turns this off."
          value={s.autoCenter}
          onChange={(v) => set({ autoCenter: v })}
        />
        <Slider label="Split line" value={s.splitX * 100} min={10} max={90} step={1} unit="%" onChange={(v) => set({ splitX: v / 100, autoCenter: false })} />
        <Slider label="Center band" value={s.centerBand * 100} min={0} max={60} step={1} unit="%" onChange={(v) => set({ centerBand: v / 100 })} />
        <Toggle label="Swap left / right" value={s.swapSides} onChange={(v) => set({ swapSides: v })} />
      </Group>

      <Group title="Vibration">
        <Slider label="Short" value={s.shortMs} min={100} max={1000} step={50} unit="ms" onChange={(v) => set({ shortMs: v })} />
        <Slider label="Long" value={s.longMs} min={400} max={3000} step={100} unit="ms" onChange={(v) => set({ longMs: v })} />
        <Slider label="Cooldown per phone" value={s.cooldownMs / 1000} min={0} max={10} step={0.5} unit="s" onChange={(v) => set({ cooldownMs: v * 1000 })} />
        <Toggle label="Reminder while hands stay up" value={s.reminderEnabled} onChange={(v) => set({ reminderEnabled: v })} />
        {s.reminderEnabled && (
          <Slider label="Remind every" value={s.reminderSec} min={3} max={60} step={1} unit="s" onChange={(v) => set({ reminderSec: v })} />
        )}
      </Group>

      <Group title="Sound">
        <Toggle label="Play tones" hint="Left = low, right = high" value={s.soundEnabled} onChange={(v) => set({ soundEnabled: v })} />
        <Slider label="Volume" value={Math.round(s.volume * 100)} min={0} max={100} step={5} unit="%" onChange={(v) => set({ volume: v / 100 })} />
      </Group>

      <Group title="Camera & model">
        <Row label="Camera">
          <select value={s.cameraId ?? ''} onChange={(e) => set({ cameraId: e.target.value || null })}>
            <option value="">Default</option>
            {snap.cameras.map((c) => (
              <option key={c.id} value={c.id}>
                {c.label}
              </option>
            ))}
          </select>
        </Row>
        <Row label="Model" hint="Lite is faster, Full sees farther">
          <select value={s.model} onChange={(e) => set({ model: e.target.value as Settings['model'] })}>
            <option value="full">Full</option>
            <option value="lite">Lite</option>
          </select>
        </Row>
      </Group>

      <button className="btn wide" onClick={() => controller.resetSettings()}>
        Reset to Defaults
      </button>
    </div>
  );
}

function Group({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="group">
      <div className="group-title">{title}</div>
      <div className="group-body">{children}</div>
    </div>
  );
}

function Row({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <div className="row">
      <div className="row-label">
        {label}
        {hint && <span className="hint">{hint}</span>}
      </div>
      {children}
    </div>
  );
}

function Toggle({ label, hint, value, onChange }: { label: string; hint?: string; value: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className="row toggle-row">
      <div className="row-label">
        {label}
        {hint && <span className="hint">{hint}</span>}
      </div>
      <input type="checkbox" role="switch" className="switch" checked={value} onChange={(e) => onChange(e.target.checked)} />
    </label>
  );
}

function Slider(props: { label: string; value: number; min: number; max: number; step: number; unit: string; onChange: (v: number) => void }) {
  const { label, value, min, max, step, unit, onChange } = props;
  const shown = Number.isInteger(step) ? Math.round(value) : value.toFixed(1);
  return (
    <div className="row slider-row">
      <div className="row-label">
        {label}
        <span className="value">
          {shown} {unit}
        </span>
      </div>
      <input type="range" min={min} max={max} step={step} value={value} onChange={(e) => onChange(Number(e.target.value))} aria-label={label} />
    </div>
  );
}
