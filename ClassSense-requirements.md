# ClassSense – Requirements Catalogue & Build Prompt (v2)

> **To Claude Code:** Build the working prototype specified below. First read the whole file, then reply with a short plan (milestones, file tree, libraries + versions) and flag anything infeasible or contradictory. Wait for my OK. Then build milestone by milestone, run and test each one, and commit after each. Never silently change a requirement – ask.

## 0. Context

HCI course prototype for persona **Maria**, a low-vision teacher who cannot see which students raise their hands. A laptop camera detects raised hands; two iPhones in her left and right trouser pockets form a **"haptic belt"** that tells her the side (which phone buzzes) and whether one or several students are waiting (short vs long buzz). Touch is used because she is talking and listening while teaching. A demo view shows the vision model at work for the presentation. Mobile hotspot from one of the iphones is available. 

## 1. System overview

```
MacBook (webcam faces class)
 ├─ Web app (browser): hand-raise detection + Demo View + sound
 └─ Node server: serves web app + WebSocket hub
        │  Wi-Fi (same network / iPhone hotspot)
        ├─ iPhone LEFT  (left pocket)  – Expo app, vibrates
        └─ iPhone RIGHT (right pocket) – Expo app, vibrates
```

## 2. Platform constraints

- **C-1** Laptop: MacBook, built-in camera (optional USB webcam selectable), Chrome or Safari.
- **C-2** Phones: 2 × iPhone. Safari on iOS does **not** support `navigator.vibrate`, so the phone side **must** be a native app: **React Native + Expo, run in Expo Go** (no Apple developer account needed). Use the Expo SDK version supported by the current App Store Expo Go.
- **C-3** Everything runs locally. No cloud, no accounts, no API keys, no video leaves the Mac.

## 3. Functional requirements

### Detection (Mac)

- **D-1** Detect people and raised hands in the browser with MediaPipe Tasks Vision **PoseLandmarker** (up to 6 people; pinned version; model file bundled locally so it works offline).
- **D-2** Hand is "raised" when a wrist is above its shoulder by a margin (default 10 % of torso height) for ≥ 500 ms; "lowered" after ≥ 800 ms below (hysteresis against flicker). Margins/timings adjustable in the Demo View.
- **D-3** Keep a stable ID per person across frames (nearest-centroid tracking).
- **D-4** Side assignment by the person's shoulder midpoint: **LEFT / CENTER / RIGHT**, using a split line (default 50 %) and a center band (default 20 % width, can be set to 0). Logic uses unmirrored camera coordinates, so the teacher's left (facing the class like the camera) = image left. Provide a **"Swap left/right"** setting.

### Vibration logic

- **V-1** A cue fires only when a person **newly** raises a hand (not while held, not on lowering).
- **V-2** Which phone: LEFT side → LEFT phone, RIGHT → RIGHT phone, CENTER → both.
- **V-3** Pattern by total raised hands in the room after the new hand: **1 → short** (one standard iOS vibration, ≈ 0.4 s); **2+ → long** (≈ 1.2 s, back-to-back vibrations). Durations configurable.
- **V-4** Cooldown of 2 s per phone (configurable). New hands during cooldown merge into one **long** cue after cooldown.
- **V-5** Optional reminder (default OFF): repeat the cue every N s while hands stay up.

### Phone app (iPhone)

- **P-1** Join the Mac by scanning a QR code shown in the Demo View (fallback: type IP), then choose role **LEFT** or **RIGHT**.
- **P-2** Vibrate on commands from the Mac and send an **ack** (with timestamp) back after each vibration.
- **P-3** Pocket mode: screen stays awake (expo-keep-awake), black low-brightness screen, touch lock (ignore touches; unlock with 3 s long-press) so pocket touches do nothing.
- **P-4** Large status text: role, connected/disconnected, last cue. "Test buzz" button (short / long).
- **P-5** Auto-reconnect; heartbeat every 2 s.

### Demo View (Mac, for presentation)

- **UI-1** Live camera with toggles for skeleton overlay, per-person box (turns bright when raised, label "RAISED" + side), and the visible split line/center band (draggable).
- **UI-2** Big counter "Hands up: N", FPS, detection-to-ack latency.
- **UI-3** Phone tiles LEFT / RIGHT: online/offline (offline shown within 5 s), last cue, test buttons (short/long).
- **UI-4** Live event log (time, person ID, side, pattern, sent, ack).
- **UI-5** Settings panel for all thresholds in D-2, D-4, V-3, V-4, V-5; settings saved in localStorage.
- **UI-7** Display mirror toggle (affects display only, never logic).

### Sound (Mac, test/demo aid)

- **S-1** Toggle, default **ON**, with volume slider. Web Audio tones mirror every cue: LEFT = low tone, RIGHT = high tone, CENTER = both; short/long matches vibration.
- **S-2** Sound plays even when no phone is connected, so detection can be tested alone.

### Manual / Wizard-of-Oz mode

- **M-1** Keyboard triggers that send real cues: `L` / `C` / `R` = short, `Shift+L/C/R` = long. Works with detection on or off (fallback if lighting fails during the demo).

### Logging

- **L-1** Log every event: detected, cue sent, ack received, latency. Export as CSV.

## 4. Non-functional requirements

- **N-1** Cue latency (hand raised → phone vibrates) ≤ 1 s on the same Wi-Fi, after the D-2 hold time.
- **N-2** Detection ≥ 15 FPS on a MacBook.
- **N-3** Privacy: no recording, no face recognition, no storage of images.
- **N-4** One command starts the Mac side (`npm run demo`), which prints the URL and shows the QR code; `npx expo start` for the phone app.
- **N-5** Readable code: TypeScript everywhere, folders `/web` (Vite + React), `/server` (Node + `ws`), `/mobile` (Expo), `/shared` (message types).
- **N-6** Unit tests (Vitest) with mocked landmarks: raised-hand classification + hysteresis, side mapping incl. swap, pattern rule (1 vs 2+), cooldown merge.

## 5. Out of scope

Face recognition, student names, recording, cloud, accounts, Android-specific code, attention/phone monitoring of students.

## 6. Deliverables

1. Working code (web, server, mobile, shared) + tests.
2. `README.md`: setup on macOS; running Expo Go on both iPhones; allowing camera, macOS firewall prompt, and iOS "Local Network" permission; turning on iPhone vibration in silent mode (Settings › Sounds & Haptics); keeping both phones on the same network; **fallback: put all devices on one iPhone's Personal Hotspot **

## 7. Acceptance checklist (definition of done)

- [ ] Both iPhones show "connected" in the Demo View; test buttons buzz the correct phone.
- [ ] One person raises a hand on the left → LEFT phone short buzz + low tone, within 1 s.
- [ ] A second person raises a hand on the right → RIGHT phone long buzz.
- [ ] Holding a hand up does not re-buzz (reminder OFF); lowering does not buzz.
- [ ] Person in the center band → both phones buzz.
- [ ] Sound toggle off → silent; vibration still works.
- [ ] Keyboard manual mode works with the camera covered.
- [ ] Phone in pocket for 10 min: stays connected, pocket touches trigger nothing.
- [ ] CSV export contains latency per cue; all unit tests pass.
- [ ] Minimalistic Design. You Apple User Interface Design standards and logos. The App should follow an Apple minimalistic mental model, so the user is able to instantly use it. If not in the developer mode, the user just opens the tool and it start immediately whithout any start button or something -> the burden to use it should be as low as possible.
