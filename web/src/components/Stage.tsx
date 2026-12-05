import { useEffect, useRef, useState } from 'react';
import type { Controller, Snapshot } from '../services/controller';
import { ConnectCard } from './ConnectCard';
import { Camera, HandRaised } from './Icons';
import { ZoneOverlay } from './ZoneOverlay';

interface Props {
  controller: Controller;
  snap: Snapshot;
  showConnect: boolean;
  onCloseConnect: () => void;
}

export function Stage({ controller, snap, showConnect, onCloseConnect }: Props) {
  const host = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const [aspect, setAspect] = useState(16 / 9);
  const s = snap.settings;

  useEffect(() => {
    const v = controller.video;
    host.current?.prepend(v);
    controller.setCanvas(canvas.current);
    const onMeta = () => v.videoWidth && setAspect(v.videoWidth / v.videoHeight);
    v.addEventListener('loadedmetadata', onMeta);
    v.addEventListener('resize', onMeta);
    onMeta();
    const ro = new ResizeObserver(() => controller.draw());
    if (canvas.current) ro.observe(canvas.current);
    return () => {
      v.removeEventListener('loadedmetadata', onMeta);
      v.removeEventListener('resize', onMeta);
      ro.disconnect();
      controller.setCanvas(null);
    };
  }, [controller]);

  const busy = snap.status === 'starting' || snap.status === 'loading-model';
  const failed = snap.status === 'camera-error' || snap.status === 'model-error';

  return (
    <section className="stage">
      <div
        className={`stage-frame ${s.mirror ? 'mirrored' : ''}`}
        ref={host}
        style={{ aspectRatio: String(aspect), ['--ar' as string]: String(aspect) }}
      >
        <canvas className="stage-canvas" ref={canvas} />
        {s.showZones && <ZoneOverlay settings={s} onChange={(p) => controller.updateSettings(p)} />}

        <div className="hud-top">
          <span className="hud-chip">
            {snap.detecting ? `${snap.fps} fps` : 'Detection paused'}
            {snap.lastLatencyMs !== null && <> · {snap.lastLatencyMs} ms</>}
          </span>
        </div>

        <div className={`hands-counter ${snap.handsUp > 0 ? 'active' : ''}`} aria-live="polite">
          <HandRaised size={30} strokeWidth={1.9} />
          <div>
            <div className="hands-label">Hands up</div>
            <div className="hands-value">{snap.handsUp}</div>
          </div>
        </div>

        {(busy || failed) && (
          <div className="stage-status">
            {busy && <div className="spinner" />}
            {failed && <Camera size={40} />}
            <p>
              {snap.status === 'starting' && 'Starting camera…'}
              {snap.status === 'loading-model' && 'Loading detection…'}
              {failed && snap.error}
            </p>
            {snap.status === 'camera-error' && (
              <button className="btn primary" onClick={() => controller.startCamera()}>
                Try Again
              </button>
            )}
            {snap.status === 'model-error' && (
              <button className="btn primary" onClick={() => location.reload()}>
                Reload
              </button>
            )}
          </div>
        )}
      </div>

      {s.soundEnabled && snap.audioBlocked && snap.status === 'running' && (
        <button className="audio-hint" onClick={() => controller.enableAudio()}>
          Click anywhere to turn on sound
        </button>
      )}

      {showConnect && <ConnectCard info={snap.info} phones={snap.phones} onClose={onCloseConnect} />}
    </section>
  );
}
