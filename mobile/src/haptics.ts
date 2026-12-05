/**
 * P-2 / V-3: iOS only offers one fixed system vibration (~0.4 s) to apps; it ignores durations.
 * A "long" cue is therefore several of those pulses back to back.
 */
import { Vibration } from 'react-native';
import { IOS_PULSE_MS, pulsesFor } from '../../shared/protocol';

let timers: ReturnType<typeof setTimeout>[] = [];

export function buzz(durationMs: number): void {
  stopBuzz();
  const n = pulsesFor(durationMs);
  for (let i = 0; i < n; i++) {
    timers.push(setTimeout(() => Vibration.vibrate(), i * IOS_PULSE_MS));
  }
}

export function stopBuzz(): void {
  timers.forEach(clearTimeout);
  timers = [];
}
