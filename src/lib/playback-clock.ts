import type { SyncReference } from "../types/watch-party";

/** Format a room timestamp for manual alignment with an embedded player. */
export function formatPlaybackTime(seconds: number): string {
  const whole = Math.floor(Number.isFinite(seconds) ? Math.max(0, seconds) : 0);
  const hours = Math.floor(whole / 3600);
  const minutes = Math.floor((whole % 3600) / 60);
  const remainder = whole % 60;
  const pad = (value: number) => String(value).padStart(2, "0");
  return (hours ? pad(hours) + ":" : "") + pad(minutes) + ":" + pad(remainder);
}

/** Accept seconds, MM:SS or HH:MM:SS. */
export function parsePlaybackTime(input: string): number | null {
  const value = input.trim();
  if (!/^\d+(?::\d{1,2}){0,2}$/.test(value)) return null;
  const parts = value.split(":").map(Number);
  if (parts.length > 1 && parts.slice(1).some((part) => part >= 60)) return null;
  const seconds = parts.reduce((total, part) => total * 60 + part, 0);
  return Number.isSafeInteger(seconds) ? seconds : null;
}
/** Project a locally received room reference to the current playback time. */
export function getPlaybackTarget(reference: SyncReference, now = Date.now()): number {
  const elapsed = reference.isPlaying ? Math.max(0, now - reference.updatedAt) / 1000 : 0;
  return Math.max(0, reference.currentTime + elapsed * (reference.playbackRate || 1));
}
