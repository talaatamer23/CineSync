"use client";

import { useEffect, useRef, useState, type RefObject } from "react";
import type Hls from "hls.js";
import { describeHlsFailure } from "@/lib/playback-diagnostics";

interface HlsMediaProps {
  src: string;
  mediaRef: RefObject<HTMLVideoElement | null>;
  controls: boolean;
  volume: number;
  muted: boolean;
  onReady: () => void;
  onPlay: () => void;
  onPause: () => void;
  onSeeked: () => void;
  onRateChange: () => void;
  onError: (message: string) => void;
}

/** HLS exposes quality levels and alternate tracks through hls.js. */
export function HlsMedia(props: HlsMediaProps) {
  const { src, mediaRef, controls, volume, muted } = props;
  const hlsRef = useRef<Hls | null>(null);
  const callbacks = useRef(props);
  const [levels, setLevels] = useState<{ index: number; label: string }[]>([]);
  const [subtitles, setSubtitles] = useState<{ index: number; label: string }[]>([]);
  const [audioTracks, setAudioTracks] = useState<{ index: number; label: string }[]>([]);
  const [audioTrack, setAudioTrack] = useState(0);
  const [quality, setQuality] = useState(-1);
  const [subtitle, setSubtitle] = useState(-1);

  useEffect(() => {
    callbacks.current = props;
  }, [props]);

  useEffect(() => {
    if (mediaRef.current) mediaRef.current.volume = volume;
  }, [mediaRef, volume]);

  useEffect(() => {
    const media = mediaRef.current;
    if (!media) return;
    let disposed = false;
    let instance: Hls | null = null;
    let attemptedMediaRecovery = false;

    void import("hls.js").then(({ default: HlsClass }) => {
      if (disposed) return;
      if (!HlsClass.isSupported()) {
        media.src = src;
        return;
      }
      instance = new HlsClass();
      hlsRef.current = instance;
      const hls = instance;
      hls.subtitleDisplay = false;
      hls.on(HlsClass.Events.MANIFEST_PARSED, () => {
        setLevels(hls.levels.map((level, index) => ({
          index,
          label: level.height ? `${level.height}p` : `${Math.round(level.bitrate / 1000)} kbps`,
        })));
      });
      hls.on(HlsClass.Events.SUBTITLE_TRACKS_UPDATED, () => {
        setSubtitles(hls.subtitleTracks.map((track, index) => ({
          index,
          label: track.name || track.lang || `Track ${index + 1}`,
        })));
      });
      hls.on(HlsClass.Events.AUDIO_TRACKS_UPDATED, () => {
        setAudioTracks(hls.audioTracks.map((track, index) => ({
          index,
          label: track.name || track.lang || `Track ${index + 1}`,
        })));
        setAudioTrack(hls.audioTrack);
      });
      hls.on(HlsClass.Events.AUDIO_TRACK_SWITCHED, (_, data) => {
        setAudioTrack(data.id);
      });
      hls.on(HlsClass.Events.ERROR, (_, data) => {
        if (!data.fatal) return;
        if (data.type === HlsClass.ErrorTypes.MEDIA_ERROR && !attemptedMediaRecovery) {
          attemptedMediaRecovery = true;
          hls.recoverMediaError();
          return;
        }
        callbacks.current.onError(describeHlsFailure(data.type));
      });
      hls.attachMedia(media);
      hls.loadSource(src);
    }).catch(() => {
      if (!disposed) callbacks.current.onError(describeHlsFailure("otherError"));
    });

    return () => {
      disposed = true;
      instance?.destroy();
      hlsRef.current = null;
      media.removeAttribute("src");
    };
  }, [src, mediaRef]);

  return (
    <>
      <video
        ref={mediaRef}
        controls={controls}
        playsInline
        muted={muted}
        onLoadedMetadata={props.onReady}
        onPlay={props.onPlay}
        onPause={props.onPause}
        onSeeked={props.onSeeked}
        onRateChange={props.onRateChange}
        onError={() => props.onError(describeHlsFailure("mediaError"))}
        style={{ width: "100%", height: "100%", objectFit: "contain" }}
      />
      {(levels.length > 0 || subtitles.length > 0 || audioTracks.length > 1) && (
        <div className="absolute bottom-14 right-3 z-20 flex flex-wrap gap-2 rounded-xl bg-black/80 p-2 text-xs text-white">
          {levels.length > 0 && (
            <label className="flex items-center gap-1">
              Quality
              <select
                className="rounded bg-zinc-800 px-2 py-1"
                value={quality}
                onChange={(event) => {
                  const value = Number(event.target.value);
                  if (hlsRef.current) hlsRef.current.currentLevel = value;
                  setQuality(value);
                }}
              >
                <option value={-1}>Auto</option>
                {levels.map((level) => <option key={level.index} value={level.index}>{level.label}</option>)}
              </select>
            </label>
          )}
          {subtitles.length > 0 && (
            <label className="flex items-center gap-1">
              Subtitles
              <select
                className="rounded bg-zinc-800 px-2 py-1"
                value={subtitle}
                onChange={(event) => {
                  const value = Number(event.target.value);
                  if (hlsRef.current) {
                    hlsRef.current.subtitleTrack = value;
                    hlsRef.current.subtitleDisplay = value >= 0;
                  }
                  setSubtitle(value);
                }}
              >
                <option value={-1}>Off</option>
                {subtitles.map((track) => <option key={track.index} value={track.index}>{track.label}</option>)}
              </select>
            </label>
          )}
          {audioTracks.length > 1 && (
            <label className="flex items-center gap-1">
              Audio
              <select className="rounded bg-zinc-800 px-2 py-1" value={audioTrack}
                onChange={(event) => {
                  const value = Number(event.target.value);
                  if (hlsRef.current) hlsRef.current.audioTrack = value;
                  setAudioTrack(value);
                }}>
                {audioTracks.map((track) => <option key={track.index} value={track.index}>{track.label}</option>)}
              </select>
            </label>
          )}
        </div>
      )}
    </>
  );
}
