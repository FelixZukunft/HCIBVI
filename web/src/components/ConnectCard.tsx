import QRCode from 'qrcode';
import { useEffect, useMemo, useState } from 'react';
import { makeQrPayload, ROLES, type ServerInfo } from '../../../shared/protocol';
import type { PhoneView } from '../services/controller';
import { Xmark } from './Icons';

interface Props {
  info: ServerInfo | null;
  phones: Record<'LEFT' | 'RIGHT', PhoneView>;
  onClose: () => void;
}

/** P-1: QR code the phone app scans to join this Mac. */
export function ConnectCard({ info, phones, onClose }: Props) {
  const [idx, setIdx] = useState(0);
  const [svg, setSvg] = useState('');
  const addr = info?.addresses[idx] ?? info?.addresses[0];
  const payload = useMemo(() => (addr && info ? makeQrPayload(addr.address, info.port) : null), [addr, info]);

  useEffect(() => {
    if (!payload) return setSvg('');
    QRCode.toString(payload, { type: 'svg', margin: 0, errorCorrectionLevel: 'M', color: { dark: '#000000', light: '#ffffff' } })
      .then(setSvg)
      .catch(() => setSvg(''));
  }, [payload]);

  return (
    <div className="connect-card" role="dialog" aria-label="Connect phones">
      <button className="card-close" onClick={onClose} aria-label="Close">
        <Xmark size={14} />
      </button>
      <h2>Connect phones</h2>
      <p className="muted">Open ClassSense on each iPhone and scan this code.</p>
      {payload ? (
        <>
          <div className="qr" dangerouslySetInnerHTML={{ __html: svg }} />
          <div className="address">
            {addr!.address}:{info!.port}
          </div>
          {info!.addresses.length > 1 && (
            <select className="address-select" value={idx} onChange={(e) => setIdx(Number(e.target.value))} aria-label="Network">
              {info!.addresses.map((a, i) => (
                <option key={a.address} value={i}>
                  {a.address} ({a.name})
                </option>
              ))}
            </select>
          )}
        </>
      ) : (
        <p className="warning">
          {info ? 'No network. Join Wi-Fi or an iPhone Personal Hotspot.' : 'Waiting for the ClassSense server…'}
        </p>
      )}
      <ul className="connect-status">
        {ROLES.map((r) => (
          <li key={r} className={phones[r].online ? 'online' : ''}>
            <span className="dot" />
            {r === 'LEFT' ? 'Left pocket' : 'Right pocket'}
            <span className="muted">{phones[r].online ? 'Connected' : 'Waiting'}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
