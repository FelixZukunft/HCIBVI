// Copies the pinned MediaPipe WASM runtime into web/public so the app works fully offline (D-1, C-3).
import { cpSync, existsSync, mkdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const src = path.join(root, 'node_modules/@mediapipe/tasks-vision/wasm');
const dst = path.join(root, 'web/public/mediapipe/wasm');
if (!existsSync(src)) {
  console.error('MediaPipe not installed – run `npm install` first.');
  process.exit(1);
}
mkdirSync(dst, { recursive: true });
cpSync(src, dst, { recursive: true });

for (const m of ['lite', 'full']) {
  const f = path.join(root, `web/public/models/pose_landmarker_${m}.task`);
  if (!existsSync(f)) {
    console.error(`Missing model ${f}. It is committed to the repo – restore it with git checkout.`);
    process.exit(1);
  }
}
console.log('✓ MediaPipe WASM + pose models ready (offline)');
