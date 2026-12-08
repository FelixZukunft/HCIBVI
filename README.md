# ClassSense

ClassSense helps a teacher with low vision notice when students raise their hands.

A laptop camera at the front of the classroom watches for raised hands. Two iPhones, one in each trouser pocket, act as a **haptic belt**: the phone on the side where a hand went up vibrates, so the teacher knows which way to turn.

- **Short buzz:** one student is waiting.
- **Long buzz:** several students are waiting.

Vibrations keep it quiet and discreet. Sound cues can be turned on instead. Everything runs locally on the Mac, and no video is recorded or sent anywhere.

## Start the tool

You need a Mac with Node.js 20 or newer and Chrome or Safari.

```bash
npm install
cd mobile && npm install && cd ..
npm run demo
```

The Demo View opens in the browser. Allow the camera when asked. Detection starts right away.

## Connect the phones

1. Install **Expo Go** from the App Store on both iPhones.
2. Sign in to the **same Expo account** on the Mac and on both phones:
   - Mac: `cd mobile && npx expo login`
   - iPhone: Expo Go › account icon (top right) › sign in
3. On the Mac, in a second terminal:
   ```bash
   cd mobile
   npx expo start
   ```
4. Scan the QR code in that terminal with the iPhone **Camera app**. ClassSense opens in Expo Go. Tap **Allow** when asked about the local network.
5. In the app, scan the QR code shown in the **Demo View** in the browser and choose **Left** or **Right**.
6. The phone shows **Connected**. Tap **Pocket Mode** and put it in your pocket. To unlock, touch and hold for 3 seconds.

The Mac and both phones must be on the same Wi-Fi. If school Wi-Fi doesn't work, connect everything to one iPhone's Personal Hotspot and restart `npm run demo`.

For vibration in silent mode, turn on Settings › Sounds & Haptics › Haptics › **Always Play**.

## If something doesn't work

- **`npx` or `npm` fails with `ETIMEDOUT`:** run `export NODE_OPTIONS=--network-family-autoselection-attempt-timeout=2000`, then try again.
- **"You need to be signed in to Expo Go and Expo CLI":** the Mac and the phone are not on the same Expo account (step 2).
- **Phone stays at "Connecting…":** check the shared Wi-Fi, and allow Local Network access for Expo Go in the iPhone settings.

Terminal 1

npm install
cd mobile && npm install && cd ..
npm run demo

Then

cd mobile && npx expo login

Then

cd mobile && npx expo start

change mac on expo app und den expo qr code scannen.
