import type { SyncReference } from "../types/watch-party";
import { getPlaybackTarget } from "./playback-clock";

export const CINESRC_ORIGIN = "https://cinesrc.st";

export function getCineSrcEmbedUrl(input: string): string | null {
  try {
    const url = new URL(input);
    if (url.origin !== CINESRC_ORIGIN || !/^\/embed\/(movie|tv)\/\d+\/?$/.test(url.pathname)) return null;
    url.searchParams.set("autoplay", "false");
    url.searchParams.set("autonext", "false");
    return url.href;
  } catch {
    return null;
  }
}

const eventTypes = new Set([
  "cinesrc:ready", "cinesrc:timeupdate", "cinesrc:play", "cinesrc:pause",
  "cinesrc:seeked", "cinesrc:ratechange", "cinesrc:ended",
]);

export interface CineSrcEvent {
  type: string;
  currentTime?: number;
  playbackRate?: number;
}

export function readCineSrcEvent(data: unknown): CineSrcEvent | null {
  if (!data || typeof data !== "object" || !("type" in data) ||
    typeof data.type !== "string" || !eventTypes.has(data.type)) return null;
  const currentTime = "currentTime" in data && typeof data.currentTime === "number" &&
    Number.isFinite(data.currentTime) && data.currentTime >= 0 ? data.currentTime : undefined;
  const playbackRate = "playbackRate" in data && typeof data.playbackRate === "number" &&
    Number.isFinite(data.playbackRate) && data.playbackRate > 0 ? data.playbackRate : undefined;
  return {
    type: data.type,
    ...(currentTime !== undefined ? { currentTime } : {}),
    ...(playbackRate !== undefined ? { playbackRate } : {}),
  };
}

export function makeCineSrcCommand(command: string, args: number[] = []) {
  return { type: "cinesrc:command", command, args };
}
export function getCineSrcCorrections(room: SyncReference, player: SyncReference | null, now = Date.now()) {
  const commands = [];
  const target = getPlaybackTarget(room, now);
  if (!player || Math.abs(getPlaybackTarget(player, now) - target) > 1.5) {
    commands.push(makeCineSrcCommand("seek", [target]));
  }
  if (!player || Math.abs(player.playbackRate - room.playbackRate) > 0.05) {
    commands.push(makeCineSrcCommand("setPlaybackRate", [room.playbackRate]));
  }
  if (!player || player.isPlaying !== room.isPlaying) {
    commands.push(makeCineSrcCommand(room.isPlaying ? "play" : "pause"));
  }
  return commands;
}
