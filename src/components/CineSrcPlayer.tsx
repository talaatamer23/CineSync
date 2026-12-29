"use client";

import { useEffect, useRef, useState } from "react";
import {
  CINESRC_ORIGIN, getCineSrcCorrections, readCineSrcEvent,
} from "@/lib/cinesrc-player";
import { getPlaybackTarget } from "@/lib/playback-clock";
import type { SyncReference, VideoState } from "@/types/watch-party";

interface CineSrcPlayerProps {
  src: string;
  video: VideoState;
  remoteSyncNonce: number;
  requestedSyncNonce: number;
  syncReference: SyncReference | null;
  isHost: boolean;
  canControl: boolean;
  onPlay: (time: number) => void;
  onPause: (time: number) => void;
  onSeek: (time: number) => void;
  onRateChange: (rate: number, time: number) => void;
  onHeartbeat: (state: { currentTime: number; isPlaying: boolean; playbackRate: number }) => void;
}

/** Synchronize CineSrc's documented iframe events and commands with the room. */
export function CineSrcPlayer(props: CineSrcPlayerProps) {
  const iframeRef = useRef<HTMLIFrameElement>(null);
  const latest = useRef(props);
  const position = useRef<SyncReference | null>(null);
  const ignoreEventsUntil = useRef(0);
  const [ready, setReady] = useState(false);

  useEffect(() => { latest.current = props; }, [props]);

  useEffect(() => {
    const receive = (event: MessageEvent) => {
      if (event.origin !== CINESRC_ORIGIN || event.source !== iframeRef.current?.contentWindow) return;
      const message = readCineSrcEvent(event.data);
      if (!message) return;
      if (message.type === "cinesrc:ready") {
        setReady(true);
        return;
      }
      const now = Date.now();
      const previous = position.current ?? {
        currentTime: 0, isPlaying: false, playbackRate: 1, updatedAt: now,
      };
      const next: SyncReference = {
        ...previous,
        currentTime: message.currentTime ?? getPlaybackTarget(previous, now),
        playbackRate: message.playbackRate ?? previous.playbackRate,
        updatedAt: now,
      };
      if (message.type === "cinesrc:play") next.isPlaying = true;
      if (message.type === "cinesrc:pause" || message.type === "cinesrc:ended") next.isPlaying = false;
      position.current = next;
      if (!latest.current.canControl || now < ignoreEventsUntil.current) return;
      if (message.type === "cinesrc:play") latest.current.onPlay(next.currentTime);
      if (message.type === "cinesrc:pause" || message.type === "cinesrc:ended") latest.current.onPause(next.currentTime);
      if (message.type === "cinesrc:seeked") latest.current.onSeek(next.currentTime);
      if (message.type === "cinesrc:ratechange") latest.current.onRateChange(next.playbackRate, next.currentTime);
    };
    window.addEventListener("message", receive);
    return () => window.removeEventListener("message", receive);
  }, []);

  const { remoteSyncNonce, syncReference, isHost } = props;
  useEffect(() => {
    if (!ready) return;
    const reference = !isHost && syncReference ? syncReference : latest.current.video;
    const commands = getCineSrcCorrections(reference, position.current);
    if (!commands.length) return;
    ignoreEventsUntil.current = Date.now() + 1200;
    for (const command of commands) {
      iframeRef.current?.contentWindow?.postMessage(command, CINESRC_ORIGIN);
    }
  }, [ready, remoteSyncNonce, syncReference, isHost]);

  useEffect(() => {
    const reference = latest.current.syncReference;
    if (!ready || !props.requestedSyncNonce || isHost || !reference) return;
    ignoreEventsUntil.current = Date.now() + 1200;
    iframeRef.current?.contentWindow?.postMessage({
      type: "cinesrc:command", command: "seek", args: [getPlaybackTarget(reference)],
    }, CINESRC_ORIGIN);
    iframeRef.current?.contentWindow?.postMessage({
      type: "cinesrc:command", command: reference.isPlaying ? "play" : "pause", args: [],
    }, CINESRC_ORIGIN);
  }, [ready, props.requestedSyncNonce, isHost]);

  useEffect(() => {
    if (!ready || !isHost) return;
    const timer = setInterval(() => {
      if (!position.current) return;
      latest.current.onHeartbeat({
        currentTime: getPlaybackTarget(position.current),
        isPlaying: position.current.isPlaying,
        playbackRate: position.current.playbackRate,
      });
    }, 4000);
    return () => clearInterval(timer);
  }, [ready, isHost]);

  return (
    <div className="flex h-full w-full min-h-[240px] flex-col overflow-hidden rounded-2xl border border-white/10 bg-black">
      <iframe ref={iframeRef} src={props.src} title="CineSrc synchronized player"
        allow="autoplay; fullscreen; encrypted-media; picture-in-picture" allowFullScreen
        className="min-h-0 flex-1 w-full border-0" />
      <div className="bg-zinc-950 px-3 py-2 text-xs text-zinc-300">
        {ready ? "CineSrc room synchronization" : "Waiting for CineSrc player…"}
        {!props.canControl && " · Host controls playback"}
        {" · If autoplay is blocked, press play in the player."}
      </div>
    </div>
  );
}
