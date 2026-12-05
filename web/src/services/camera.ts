/** C-1: built-in camera by default, any other camera selectable. Frames never leave the browser (N-3). */

export async function openCamera(deviceId: string | null): Promise<MediaStream> {
  const video: MediaTrackConstraints = {
    width: { ideal: 1280 },
    height: { ideal: 720 },
    frameRate: { ideal: 30 },
  };
  if (deviceId) video.deviceId = { exact: deviceId };
  try {
    return await navigator.mediaDevices.getUserMedia({ video, audio: false });
  } catch (err) {
    // A remembered camera that was unplugged → fall back to the default one.
    if (deviceId && err instanceof DOMException && (err.name === 'OverconstrainedError' || err.name === 'NotFoundError')) {
      return openCamera(null);
    }
    throw err;
  }
}

export async function listCameras(): Promise<{ id: string; label: string }[]> {
  const devices = await navigator.mediaDevices.enumerateDevices();
  return devices
    .filter((d) => d.kind === 'videoinput')
    .map((d, i) => ({ id: d.deviceId, label: d.label || `Camera ${i + 1}` }));
}

export function stopStream(stream: MediaStream | null): void {
  stream?.getTracks().forEach((t) => t.stop());
}

export function describeCameraError(err: unknown): string {
  if (err instanceof DOMException) {
    if (err.name === 'NotAllowedError') return 'Camera access is blocked. Allow the camera in the browser’s address bar, then try again.';
    if (err.name === 'NotFoundError') return 'No camera found. Connect a camera and try again.';
    if (err.name === 'NotReadableError') return 'The camera is in use by another app. Close it and try again.';
  }
  return 'The camera could not be started.';
}
