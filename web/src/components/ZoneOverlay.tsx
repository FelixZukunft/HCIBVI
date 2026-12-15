/**
 * UI-1: visible, draggable split line and center band. Works in display coordinates,
 * converts back to unmirrored logic coordinates (UI-7: mirroring never changes logic).
 */
import { useRef } from 'react';
import type { Side } from '../../../shared/protocol';
import { clamp, type Settings } from '../core/settings';

interface Props {
  settings: Settings;
  onChange: (p: Partial<Settings>) => void;
}

export function ZoneOverlay({ settings, onChange }: Props) {
  const ref = useRef<HTMLDivElement>(null);
  const { splitX, centerBand, mirror, swapSides, autoCenter } = settings;
  const disp = (x: number) => (mirror ? 1 - x : x);
  const half = centerBand / 2;

  // Display-space positions (%)
  const split = disp(splitX) * 100;
  const bandA = Math.min(disp(splitX - half), disp(splitX + half)) * 100;
  const bandB = Math.max(disp(splitX - half), disp(splitX + half)) * 100;

  const name = (logic: 'LEFT' | 'RIGHT'): Side => (swapSides ? (logic === 'LEFT' ? 'RIGHT' : 'LEFT') : logic);
  // Which logic side is on the display's left?
  const displayLeft = mirror ? name('RIGHT') : name('LEFT');
  const displayRight = mirror ? name('LEFT') : name('RIGHT');

  const logicX = (clientX: number) => {
    const r = ref.current!.getBoundingClientRect();
    const d = clamp((clientX - r.left) / r.width, 0, 1);
    return mirror ? 1 - d : d;
  };

  const drag = (kind: 'split' | 'band') => (e: React.PointerEvent) => {
    e.preventDefault();
    e.stopPropagation();
    const target = e.currentTarget as HTMLElement;
    target.setPointerCapture(e.pointerId);
    const move = (ev: PointerEvent) => {
      const x = logicX(ev.clientX);
      if (kind === 'split') {
        // Moving the line by hand overrides auto-center until it is turned on again.
        onChange({ splitX: Math.round(clamp(x, 0.1, 0.9) * 1000) / 1000, autoCenter: false });
      } else {
        onChange({ centerBand: Math.round(clamp(2 * Math.abs(x - splitX), 0, 0.6) * 1000) / 1000 });
      }
    };
    const up = () => {
      target.removeEventListener('pointermove', move);
      target.removeEventListener('pointerup', up);
      target.removeEventListener('pointercancel', up);
    };
    target.addEventListener('pointermove', move);
    target.addEventListener('pointerup', up);
    target.addEventListener('pointercancel', up);
  };

  return (
    <div className={`zones ${autoCenter ? 'auto' : ''}`} ref={ref}>
      {centerBand > 0 && (
        <div className="zone-band" style={{ left: `${bandA}%`, width: `${bandB - bandA}%` }}>
          <div className="band-edge left" onPointerDown={drag('band')} title="Drag to resize the center band" />
          <div className="band-edge right" onPointerDown={drag('band')} title="Drag to resize the center band" />
        </div>
      )}
      <div className="zone-split" style={{ left: `${split}%` }} onPointerDown={drag('split')} title="Drag to move the split line">
        <span className="split-knob" />
      </div>
      <button
        type="button"
        className={`split-auto ${autoCenter ? 'on' : ''}`}
        style={{ left: `${split}%` }}
        onClick={() => onChange({ autoCenter: !autoCenter })}
        aria-pressed={autoCenter}
        title={autoCenter ? 'The line follows the middle of the class. Click to fix it where it is.' : 'Click to put the line in the middle of the class automatically'}
      >
        {autoCenter ? 'Auto-centered' : 'Auto-center'}
      </button>
      <div className="zone-labels">
        <span className="zone-label" style={{ left: `${(centerBand > 0 ? bandA : split) / 2}%` }}>
          {displayLeft}
        </span>
        {centerBand > 0 && (
          <span className="zone-label center" style={{ left: `${(bandA + bandB) / 2}%` }}>
            CENTER
          </span>
        )}
        <span className="zone-label" style={{ left: `${((centerBand > 0 ? bandB : split) + 100) / 2}%` }}>
          {displayRight}
        </span>
      </div>
    </div>
  );
}
