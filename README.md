# ClassSense

A laptop camera notices when students raise their hands. Two iPhones, one in each trouser pocket, form a **haptic belt**: the phone on the students' side buzzes. A **short** buzz means one hand is up; a **long** buzz means two or more. Built for Maria, a low-vision teacher who cannot see raised hands. Everything runs locally: no cloud, no accounts, and no video leaves the Mac.

```
MacBook (camera faces the class)
 ├─ Demo View in the browser: hand detection, overlays, tones      web/
 └─ Node server: serves the Demo View + WebSocket hub              server/
        │  same Wi-Fi, or an iPhone Personal Hotspot
        ├─ iPhone LEFT  (left pocket)  – Expo Go app, vibrates     mobile/
        └─ iPhone RIGHT (right pocket) – Expo Go app, vibrates
                                          shared message types    shared/
```

---

## 1. Set up the Mac (once)

You need **Node.js 20 or newer** (`node -v`) and Chrome or Safari.

```bash
cd ClassSense
npm install                 # Mac side (web + server)
cd mobile && npm install    # phone app
cd ..
```

## 2. Start the Mac side

```bash
npm run demo
```

This builds the Demo View, starts the server, opens **http://localhost:8787** in your browser, and prints the address and a QR code for the phones.

- **Camera:** the first time, the browser asks for the camera. Click **Allow**. Detection starts by itself; there is no start button.
- **macOS firewall:** if macOS asks *"Do you want the application 'node' to accept incoming network connections?"*, click **Allow**. If you clicked Deny by mistake, go to System Settings › Network › Firewall › Options and set `node` to *Allow incoming connections*.
- **Sound:** browsers only play audio after you interact with the page once. If you see *"Click anywhere to turn on sound"*, click anywhere.

## 3. Put the app on both iPhones (Expo Go)

1. On **each** iPhone, install **Expo Go** from the App Store (free, no Apple developer account needed).
2. **Sign in to Expo once.** On a physical iPhone, Expo Go only opens a project when Expo Go and the Expo CLI are signed in to the *same* Expo account. A free account is enough: [expo.dev/signup](https://expo.dev/signup).
   - Mac: `cd mobile && npx expo login` (check with `npx expo whoami`)
   - Each iPhone: Expo Go › account icon (top right) › sign in with the same account

   Otherwise the phone shows *"You need to be signed in to Expo Go and Expo CLI to open your project."* The account is only needed for Expo's developer tooling. ClassSense itself runs locally, and cues never leave your network.
3. On the Mac, in a second terminal window:
   ```bash
   cd mobile
   npx expo start
   ```
4. Scan the QR code in that terminal with the **iPhone Camera app** and tap the banner. ClassSense opens inside Expo Go.
5. **Local Network permission:** iOS asks *"Expo Go would like to find and connect to devices on your local network"*. Tap **Allow**. Without it the phone cannot reach the Mac. If you tapped Don't Allow, go to Settings › Privacy & Security › Local Network › **Expo Go** and turn it on.

> There are **two different QR codes**. The one in the `expo start` terminal *opens the app* in Expo Go. The one in the Demo View (browser) *connects the app to the Mac*.

## 4. Connect each phone

1. In the ClassSense app, tap **Allow Camera**, then point the phone at the **Connect phones** card in the Demo View. (You can reopen the card with the QR button in the toolbar.) If scanning doesn't work, tap *Enter Address Manually* and type the address shown under the QR code, e.g. `172.20.10.7:8787`.
2. Choose **Left** or **Right**.
3. The phone shows **Connected**, and in the Demo View its pill (*Left* / *Right*) turns green. The connect card closes by itself once both phones are in.

Each phone remembers its setup. Next time, open the app and it reconnects straight away.

**Pocket mode:** tap **Pocket Mode**. If nobody touches the phone, it also starts by itself 20 s after connecting. The screen goes black and dim, and every touch is ignored, so nothing happens in a pocket. To unlock, **touch and hold for 3 seconds**. The phone stays awake while ClassSense is open.

## 5. Make sure the phones vibrate

- **Vibration in silent mode:** Settings › **Sounds & Haptics** › *Haptics* → **Always Play**. On older iOS versions, turn on *Vibrate on Silent*. Otherwise a phone with the ring/silent switch (or Action button) set to silent won't buzz.
- Settings › Accessibility › Touch › **Vibration** must be **on**. If it is off, iOS blocks every vibration.
- Focus modes don't block vibrations from an open app. Low Power Mode can make the screen sleep sooner, but ClassSense keeps it awake.
- Test it: tap **Test Short** / **Test Long** on the phone, or use the test buttons in the Demo View (developer mode › Phones).

## 6. Same network, or the Personal Hotspot fallback

The Mac and both iPhones must be on the **same network**. School Wi-Fi often blocks devices from talking to each other ("client isolation"). If the phones stay at *Connecting…*, use one iPhone's hotspot:

1. iPhone A (say, the LEFT one): Settings › **Personal Hotspot** › *Allow Others to Join* **on**. Keep this screen open while the others join.
2. Mac: join iPhone A's Wi-Fi network.
3. iPhone B: join iPhone A's Wi-Fi network too.
4. iPhone A itself is the hotspot. It can reach the Mac without changing anything.
5. **Restart `npm run demo`** (and `npx expo start`) so the new address (usually `172.20.10.x`) shows in the QR code. Then scan again in the app (*Change Mac*).

Everything keeps working without internet: the detection model and runtime are bundled.

---

## Using the Demo View

| What | How |
|---|---|
| Hands up | big counter at the bottom left; green while hands are up |
| Phone status | *Left* / *Right* pills in the toolbar. They pulse blue on every cue and turn grey within 5 s if a phone drops out |
| Sound on/off | speaker button. Left = low tone, right = high tone, center = both; short/long like the vibration |
| Split line / center band | drag the white handle to move the split; drag the band edges to resize. Students in the band buzz both phones |
| **Manual cues (Wizard of Oz)** | `L` / `C` / `R` = short buzz left / both / right; `Shift` + `L`/`C`/`R` = long. Works with detection on or off and with the camera covered |
| Developer mode | sidebar button (top right): **Phones** (status, test buttons, latency), **Log** (live events, **Export CSV**), **Settings** (all thresholds), and a pause-detection button |

**Settings** (saved in the browser): raise margin (% of torso), raise/lower hold times, split line, center band (0 = off), swap left/right, short/long duration, cooldown, reminder on/off and interval, sound and volume, mirror image (display only, never affects the logic), skeleton/box/zone overlays, camera, and model (*Full* sees farther; *Lite* is faster).

**CSV columns:** `time_iso, event, person_ids, side, cue_id, target_phone, pattern, reason, duration_ms, delivered, ack_time_iso, latency_sent_to_ack_ms, latency_detect_to_ack_ms, note`. Events: `raised`, `lowered`, `lost` (person left view), `cue`, `dropped`, `phone` (connected/offline).

### Detection and cue rules

- A hand counts as **raised** when a wrist is above its own shoulder by 10 % of torso height for 500 ms. It counts as **lowered** after 800 ms below that line. If the hips are hidden behind a desk, torso height is estimated from shoulder width.
- Each person keeps an ID (nearest-centroid tracking). Their **side** comes from the shoulder midpoint in the unmirrored camera image. The camera and the teacher face the class, so image left = teacher's left. Use *Swap left/right* if the camera faces the other way.
- A cue fires only when a hand goes **up**: not while it is held, not when it is lowered.
- **Short** if that is the only hand up in the room, **long** if 2 or more are up.
- **2 s cooldown per phone.** Hands raised during the cooldown are merged into **one long cue** when the cooldown ends. If all those hands are already down again by then, the merged cue is dropped and logged as `dropped`, so Maria is never sent to a student who is no longer waiting.
- Optional **reminder** (off by default): repeats the cue every N s while hands stay up.

### Simulating phones (no iPhones needed)

```bash
npm run phones:sim            # two fake phones (LEFT + RIGHT) print each buzz and send acks
npm run phones:sim -- LEFT    # only one
```

---

## Development

```bash
npm test             # 43 unit + integration tests (Vitest)
npm run typecheck    # web + server; mobile: cd mobile && npx tsc --noEmit
npm run dev          # Vite dev server on :5173 with hot reload + Node server on :8787
```

Tests use mocked pose landmarks. They cover raised-hand classification and hysteresis, side mapping (center band, swap), the 1-vs-2+ pattern rule, cooldown merge, reminders, tracking, CSV latency, the WebSocket hub, and the phone app's connection code against the real hub (vibrate → ack, reconnect after a server restart, heartbeats).

| Folder | Contents |
|---|---|
| `shared/protocol.ts` | all WebSocket message types and constants |
| `web/src/core/` | pure logic: `handRaise`, `tracker`, `side`, `cueEngine`, `pipeline`, `eventLog`, `settings` |
| `web/src/services/` | camera, MediaPipe wrapper, overlay drawing, socket, Web Audio, `controller` (runs everything) |
| `web/src/components/` | React UI |
| `server/src/` | static server, `/api/info`, WebSocket hub |
| `mobile/` | Expo app: `App.tsx`, `src/link.ts` (connection), `src/haptics.ts`, `src/screens/` |

**Pinned versions:** `@mediapipe/tasks-vision` 1.3.0 (WASM copied to `web/public/mediapipe/` at build time; models `pose_landmarker_full/lite.task` float16 v1 in `web/public/models/`), React 19.3, Vite 8.3, `ws` 8.23, Expo SDK 58 / React Native 0.88.

## Troubleshooting

| Problem | Fix |
|---|---|
| Phone stays at *Connecting…* | Same network? Local Network permission for Expo Go? macOS firewall allows `node`? Try the hotspot fallback. |
| *"You need to be signed in to Expo Go and Expo CLI"* | Section 3, step 2: same Expo account in `npx expo login` and in Expo Go, then tap *Try Again* |
| `expo start` QR doesn't open the app | Phone and Mac on the same network; or `npx expo start --tunnel` (needs internet) |
| No vibration | Section 5: Haptics *Always Play*, Accessibility › Vibration on |
| *Camera access is blocked* | Click the camera icon in the address bar › Allow, then *Try Again* |
| Low FPS (< 15) | Settings › Model › **Lite**; close other camera apps |
| Port 8787 in use by another app | Nothing to do: ClassSense takes the next free port (8788, …) and prints it. To force one: `PORT=8800 npm run demo`. Phones read the port from the QR code |
| `npm install` fails with `ETIMEDOUT` although the internet works | Node gives up on slow IPv4/IPv6 connects: `export NODE_OPTIONS=--network-family-autoselection-attempt-timeout=2000` and retry |

**Tip for the pocket:** iOS *Guided Access* (Settings › Accessibility › Guided Access, then triple-click the side button inside the app) also locks the side buttons and gestures.

## Privacy

Video frames go only to the on-device pose model in the browser. Nothing is recorded or stored, and there is no face recognition. Only anonymous track numbers and timings appear in the log. Nothing is sent outside your local network.

## Known limitations

- iOS gives apps only one fixed system vibration (~0.4 s). A "long" cue is 3 back-to-back pulses (1.2 s); the durations in Settings are rounded to whole pulses.
- MediaPipe finds people reliably when shoulders and arms are visible. Very small or heavily overlapping students may be missed. Place the camera high and centered.
- The browser tab keeps detecting when the window is in the background, but don't minimize it. If a laptop sleeps, everything stops; keep it plugged in.
