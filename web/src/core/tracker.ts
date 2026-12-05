/**
 * D-3: stable person IDs across frames by greedy nearest-centroid matching.
 */

export interface Centroid {
  x: number;
  y: number;
}

export interface TrackerOptions {
  /** Max centroid jump between frames (normalized units) to count as the same person. */
  maxDistance: number;
  /** Keep a track alive this long without a matching detection (survives short dropouts). */
  ttlMs: number;
}

export const DEFAULT_TRACKER: TrackerOptions = { maxDistance: 0.15, ttlMs: 1000 };

interface Track {
  id: number;
  c: Centroid;
  lastSeen: number;
}

export interface TrackUpdate {
  /** ids[i] is the track id assigned to detection i. */
  ids: number[];
  /** Tracks dropped in this update. */
  removed: number[];
}

export class CentroidTracker {
  private tracks = new Map<number, Track>();
  private nextId = 1;

  constructor(private opts: TrackerOptions = DEFAULT_TRACKER) {}

  update(detections: Centroid[], now: number): TrackUpdate {
    const ids = new Array<number>(detections.length).fill(-1);
    const pairs: { d: number; det: number; id: number }[] = [];
    for (let det = 0; det < detections.length; det++) {
      for (const t of this.tracks.values()) {
        const d = Math.hypot(detections[det].x - t.c.x, detections[det].y - t.c.y);
        if (d <= this.opts.maxDistance) pairs.push({ d, det, id: t.id });
      }
    }
    pairs.sort((a, b) => a.d - b.d);
    const usedTracks = new Set<number>();
    for (const p of pairs) {
      if (ids[p.det] !== -1 || usedTracks.has(p.id)) continue;
      ids[p.det] = p.id;
      usedTracks.add(p.id);
    }
    for (let det = 0; det < detections.length; det++) {
      if (ids[det] === -1) ids[det] = this.nextId++;
      this.tracks.set(ids[det], { id: ids[det], c: { ...detections[det] }, lastSeen: now });
    }
    const removed: number[] = [];
    for (const t of this.tracks.values()) {
      if (now - t.lastSeen > this.opts.ttlMs) {
        removed.push(t.id);
        this.tracks.delete(t.id);
      }
    }
    return { ids, removed };
  }

  get size(): number {
    return this.tracks.size;
  }

  reset(): void {
    this.tracks.clear();
    this.nextId = 1;
  }
}
