"use client";

import dynamic from "next/dynamic";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  AlertCircle,
  ExternalLink,
  Film,
  Lock,
  Maximize,
  Play,
  Radio,
  RefreshCw,
  Tv,
  Volume2,
  VolumeX,
} from "lucide-react";
import { detectVideoSourceType, EMBED_URL_PREFIX } from "@/lib/room-utils";
import { getPlaybackTarget } from "@/lib/playback-clock";
import type { SyncReference, VideoState } from "@/types/watch-party";
import { HlsMedia } from "@/components/HlsMedia";
import { CineSrcPlayer } from "@/components/CineSrcPlayer";
import { getCineSrcEmbedUrl } from "@/lib/cinesrc-player";

const ReactPlayer = dynamic(() => import("react-player"), {
  ssr: false,
  loading: () => (
    <div className="flex h-full w-full items-center justify-center bg-black text-sm text-zinc-400">
      Initializing player...
    </div>
  ),
});

interface VideoPlayerProps {
  video: VideoState;
  remoteSyncNonce: number;
  requestedSyncNonce: number;
  syncReference: SyncReference | null;
  fallbackEmbedUrl?: string | null;
  isHost: boolean;
  canControl: boolean;
  onPlay: (currentTime: number) => void;
  onPause: (currentTime: number) => void;
  onSeek: (currentTime: number) => void;
  onRateChange: (playbackRate: number, currentTime: number) => void;
  onHeartbeat: (state: {
    currentTime: number;
    isPlaying: boolean;
    playbackRate: number;
  }) => void;
  onRequestSync: () => void;
  onQuickLoad?: (url: string) => void;
  onUseEmbeddedPlayer?: (url: string) => void;
}

const SAMPLE_VIDEOS = [
  {
    label: "Sintel Trailer (MP4)",
    url: "https://media.w3.org/2010/05/sintel/trailer.mp4",
  },
  {
    label: "Mux Test Stream (HLS)",
    url: "https://test-streams.mux.dev/x36xhzz/x36xhzz.m3u8",
  },
];

function isValidHttpUrl(url: string): boolean {
  const clean = url.startsWith(EMBED_URL_PREFIX)
    ? url.slice(EMBED_URL_PREFIX.length)
    : url;
  try {
    const parsed = new URL(clean);
    return parsed.protocol === "http:" || parsed.protocol === "https:";
  } catch {
    return false;
  }
}

export function VideoPlayer({
  video,
  remoteSyncNonce,
  requestedSyncNonce,
  syncReference,
  fallbackEmbedUrl,
  isHost,
  canControl,
  onPlay,
  onPause,
  onSeek,
  onRateChange,
  onHeartbeat,
  onRequestSync,
  onQuickLoad,
  onUseEmbeddedPlayer,
}: VideoPlayerProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const playerRef = useRef<HTMLVideoElement | null>(null);
  const isRemoteUpdateRef = useRef(false);
  const suppressTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastManualSeekRef = useRef(0);
  const videoStateRef = useRef(video);
  useEffect(() => {
    videoStateRef.current = video;
  }, [video]);

  const [errorInfo, setErrorInfo] = useState<{ url: string; message: string } | null>(
    null
  );
  const [autoplayBlocked, setAutoplayBlocked] = useState(false);
  const [retryNonce, setRetryNonce] = useState(0);
  const [volume, setVolume] = useState(1);
  const [isMuted, setIsMuted] = useState(false);

  const sourceType = detectVideoSourceType(video.url);
  const isEmbedMode = sourceType === "embed";
  const isWebpageUrl = sourceType === "webpage";
  const hasInvalidUrl = Boolean(video.url) && !isValidHttpUrl(video.url);
  const hasError =
    hasInvalidUrl ||
    isWebpageUrl ||
    Boolean(video.url && errorInfo && errorInfo.url === video.url);
  const showAutoplayOverlay =
    autoplayBlocked && video.isPlaying && !hasError && !isEmbedMode;

  const armRemoteUpdate = useCallback((ms = 550) => {
    isRemoteUpdateRef.current = true;
    if (suppressTimerRef.current) {
      clearTimeout(suppressTimerRef.current);
    }
    suppressTimerRef.current = setTimeout(() => {
      isRemoteUpdateRef.current = false;
    }, ms);
  }, []);

  const applyReference = useCallback((reference: SyncReference, tolerance: number) => {
    const el = playerRef.current;
    if (!el) return;
    const targetRate = reference.playbackRate || 1;
    const targetTime = getPlaybackTarget(reference);
    const drift = Math.abs((el.currentTime || 0) - targetTime);
    if (drift > tolerance || Math.abs((el.playbackRate || 1) - targetRate) > 0.05 ||
      el.paused === reference.isPlaying) armRemoteUpdate(600);
    if (Math.abs((el.playbackRate || 1) - targetRate) > 0.05) {
      try {
        el.playbackRate = targetRate;
      } catch {
        // Ignore rate errors before metadata loads
      }
    }

    if (drift > tolerance && Number.isFinite(targetTime)) {
      try {
        el.currentTime = targetTime;
      } catch {
        // Ignore seek errors before metadata loads
      }
    }

    if (reference.isPlaying && el.paused) {
      const playResult = el.play?.();
      if (playResult && typeof playResult.catch === "function") {
        playResult
          .then(() => { setAutoplayBlocked(false); armRemoteUpdate(300); })
          .catch(() => setAutoplayBlocked(true));
      }
    } else if (!reference.isPlaying && !el.paused) {
      try {
        el.pause?.();
      } catch {
        // Ignore
      }
    }
  }, [armRemoteUpdate]);

  // Apply remote room events after the player has mounted.
  useEffect(() => {
    const latest = videoStateRef.current;
    if (!remoteSyncNonce || !latest.url || hasInvalidUrl || isWebpageUrl || isEmbedMode) return;
    applyReference(latest, 1.5);
  }, [remoteSyncNonce, hasInvalidUrl, isWebpageUrl, isEmbedMode, applyReference]);

  // An explicit request should correct even a small offset and bypass scrub cooldown.
  useEffect(() => {
    const latest = videoStateRef.current;
    if (!requestedSyncNonce || !latest.url || hasInvalidUrl || isWebpageUrl || isEmbedMode) return;
    applyReference(latest, 0);
  }, [requestedSyncNonce, hasInvalidUrl, isWebpageUrl, isEmbedMode, applyReference]);

  // Host-anchored drift correction for non-hosts (> 2s drift)
  useEffect(() => {
    if (
      isHost ||
      !syncReference ||
      !video.url ||
      hasInvalidUrl ||
      isWebpageUrl ||
      isEmbedMode
    ) {
      return;
    }
    // Avoid interrupting manual scrubbing
    if (Date.now() - lastManualSeekRef.current < 2000) return;
    applyReference(syncReference, 2);
  }, [
    syncReference,
    isHost,
    video.url,
    hasInvalidUrl,
    isWebpageUrl,
    isEmbedMode,
    applyReference,
  ]);

  // Host periodic sync heartbeat (every 4 seconds)
  useEffect(() => {
    if (!isHost || !video.url || hasInvalidUrl || isWebpageUrl || isEmbedMode) {
      return;
    }

    const interval = setInterval(() => {
      const el = playerRef.current;
      if (!el) return;
      onHeartbeat({
        currentTime: el.currentTime || 0,
        isPlaying: !el.paused,
        playbackRate: el.playbackRate || 1,
      });
    }, 4000);

    return () => clearInterval(interval);
  }, [isHost, video.url, hasInvalidUrl, isWebpageUrl, isEmbedMode, onHeartbeat]);

  useEffect(() => {
    return () => {
      if (suppressTimerRef.current) {
        clearTimeout(suppressTimerRef.current);
      }
    };
  }, []);

  const handleReady = () => {
    const latest = videoStateRef.current;
    applyReference(latest, 1.5);
  };

  const handlePlay = () => {
    if (isRemoteUpdateRef.current || !canControl) return;
    onPlay(playerRef.current?.currentTime || 0);
  };

  const handlePause = () => {
    if (isRemoteUpdateRef.current || !canControl) return;
    // Do not emit pause while actively seeking
    if (playerRef.current?.seeking) return;
    onPause(playerRef.current?.currentTime || 0);
  };

  const handleSeeked = () => {
    if (isRemoteUpdateRef.current || !canControl) return;
    lastManualSeekRef.current = Date.now();
    onSeek(playerRef.current?.currentTime || 0);
  };

  const handleRateChange = () => {
    if (isRemoteUpdateRef.current || !canControl) return;
    const el = playerRef.current;
    if (!el) return;
    onRateChange(el.playbackRate || 1, el.currentTime || 0);
  };

  const handleUnlockAutoplay = async () => {
    const el = playerRef.current;
    if (!el) return;
    try {
      el.muted = false;
      setIsMuted(false);
      await el.play();
      setAutoplayBlocked(false);
      onRequestSync();
    } catch {
      try {
        el.muted = true;
        setIsMuted(true);
        await el.play();
        setAutoplayBlocked(false);
        onRequestSync();
      } catch {
        setAutoplayBlocked(true);
      }
    }
  };

  const handleToggleMute = () => {
    const nextMuted = !isMuted;
    setIsMuted(nextMuted);
    if (playerRef.current) {
      playerRef.current.muted = nextMuted;
    }
  };

  const handleVolumeChange = (nextVolume: number) => {
    setVolume(nextVolume);
    const nextMuted = nextVolume === 0;
    setIsMuted(nextMuted);
    if (playerRef.current) {
      playerRef.current.volume = nextVolume;
      playerRef.current.muted = nextMuted;
    }
  };

  const handleFullscreen = () => {
    if (!containerRef.current) return;
    if (document.fullscreenElement) {
      document.exitFullscreen().catch(() => {});
    } else {
      containerRef.current.requestFullscreen().catch(() => {});
    }
  };

  if (!video.url) {
    return (
      <div className="stained-player-empty relative flex h-full w-full min-h-[240px] flex-col items-center justify-center rounded-2xl border border-white/10 p-6 text-center">
        <div className="mb-4 flex h-16 w-16 items-center justify-center rounded-2xl border border-rose-500/25 bg-rose-500/10 text-rose-400">
          <Play className="h-7 w-7 fill-current" />
        </div>
        <h2 className="text-lg font-semibold text-white">No video loaded yet</h2>
        <p className="mt-1.5 max-w-md text-sm text-zinc-400">
          {canControl
            ? "Paste a direct MP4/WebM, HLS (.m3u8), YouTube link, or video webpage URL in the top bar."
            : "Waiting for the host to load a video URL."}
        </p>

        <div className="mt-6 flex flex-wrap items-center justify-center gap-2 text-xs text-zinc-400">
          <span className="inline-flex items-center gap-1 rounded-full border border-white/10 bg-white/5 px-3 py-1">
            <Film className="h-3.5 w-3.5 text-rose-400" /> MP4 / WebM
          </span>
          <span className="inline-flex items-center gap-1 rounded-full border border-white/10 bg-white/5 px-3 py-1">
            <Radio className="h-3.5 w-3.5 text-amber-400" /> HLS (.m3u8)
          </span>
          <span className="inline-flex items-center gap-1 rounded-full border border-white/10 bg-white/5 px-3 py-1">
            <Tv className="h-3.5 w-3.5 text-sky-400" /> YouTube / Pages
          </span>
        </div>

        {canControl && onQuickLoad && (
          <div className="mt-6 flex flex-wrap items-center justify-center gap-2">
            {SAMPLE_VIDEOS.map((sample) => (
              <button
                key={sample.url}
                type="button"
                onClick={() => onQuickLoad(sample.url)}
                className="rounded-lg border border-white/10 bg-white/5 hover:bg-white/10 px-3 py-1.5 text-xs font-medium text-zinc-200 transition cursor-pointer"
              >
                Try: {sample.label}
              </button>
            ))}
          </div>
        )}
      </div>
    );
  }

  if (isEmbedMode && !hasInvalidUrl) {
    const iframeSrc = video.url.slice(EMBED_URL_PREFIX.length);
    const cineSrc = getCineSrcEmbedUrl(iframeSrc);
    if (cineSrc) {
      return <CineSrcPlayer key={cineSrc} src={cineSrc} video={video}
        remoteSyncNonce={remoteSyncNonce} requestedSyncNonce={requestedSyncNonce} syncReference={syncReference}
        isHost={isHost} canControl={canControl} onPlay={onPlay} onPause={onPause}
        onSeek={onSeek} onRateChange={onRateChange} onHeartbeat={onHeartbeat} />;
    }
    return (
      <div
        ref={containerRef}
        className="flex h-full w-full min-h-[240px] flex-col overflow-hidden rounded-2xl border border-white/10 bg-black shadow-2xl"
      >
        <iframe
          src={iframeSrc}
          title="Embedded Video Player"
          allow="autoplay; fullscreen; encrypted-media; picture-in-picture"
          allowFullScreen
          className="min-h-0 flex-1 w-full border-0"
        />
        <div className="flex items-center justify-between gap-2 bg-zinc-950 px-3 py-1.5 text-xs text-amber-200">
          <ExternalLink className="h-3 w-3" />
          Embed Mode · Third-party player (manual playback)
        <a
          href={iframeSrc}
          target="_blank"
          rel="noopener noreferrer"
          className="ml-auto text-white underline"
        >
          Open player separately
        </a>
        </div>
      </div>
    );
  }

  const resolvedErrorMessage = hasInvalidUrl
    ? "Invalid URL. Please enter a full http:// or https:// video link."
    : isWebpageUrl
      ? "Could not extract a direct video stream from this webpage."
      : errorInfo?.message ||
        "Unable to play this link. It may be private, CORS-blocked, or non-embeddable.";

  return (
    <div
      ref={containerRef}
      className="relative h-full w-full min-h-[240px] overflow-hidden rounded-2xl border border-white/10 bg-black shadow-2xl"
    >
      {!hasInvalidUrl && sourceType === "hls" && (
        <HlsMedia
          key={video.url + ":" + retryNonce}
          src={video.url}
          mediaRef={playerRef}
          controls={canControl}
          volume={volume}
          muted={isMuted}
          onReady={handleReady}
          onPlay={handlePlay}
          onPause={handlePause}
          onSeeked={handleSeeked}
          onRateChange={handleRateChange}
          onError={(message) => setErrorInfo({
            url: video.url,
            message,
          })}
        />
      )}
      {!hasInvalidUrl && !isWebpageUrl && sourceType !== "hls" && (
        <ReactPlayer
          key={video.url + ":" + retryNonce}
          ref={playerRef}
          src={video.url}
          playbackRate={video.playbackRate || 1}
          volume={volume}
          muted={isMuted}
          controls={canControl}
          playsInline
          width="100%"
          height="100%"
          onReady={handleReady}
          onLoadedMetadata={handleReady}
          onPlay={handlePlay}
          onPause={handlePause}
          onSeeked={handleSeeked}
          onRateChange={handleRateChange}
          onError={() =>
            setErrorInfo({
              url: video.url,
              message:
                sourceType === "youtube"
                  ? "This YouTube video cannot be embedded (private, age-restricted, or embedding disabled)."
                  : "Unable to load this stream. Check that the URL is public, valid, and allows CORS playback.",
            })
          }
          style={{ width: "100%", height: "100%" }}
        />
      )}

      {/* Pointer guard when non-host is locked out of playback controls */}
      {!canControl && !hasError && (
        <div aria-hidden="true" className="absolute inset-0 z-10 cursor-default" />
      )}

      {/* Top-left source & playback status badge */}
      <div className="pointer-events-none absolute top-3 left-3 z-20 flex items-center gap-2 rounded-full border border-white/10 bg-black/70 px-2.5 py-1 text-[11px] font-medium uppercase tracking-wider text-zinc-300 backdrop-blur-md">
        <span
          className={`h-1.5 w-1.5 rounded-full ${
            video.isPlaying ? "bg-emerald-400 animate-pulse" : "bg-amber-400"
          }`}
        />
        {sourceType}
        {video.playbackRate && video.playbackRate !== 1
          ? ` · ${video.playbackRate}x`
          : ""}
      </div>

      {canControl && fallbackEmbedUrl && onUseEmbeddedPlayer && !hasError && (
        <button
          type="button"
          onClick={() => onUseEmbeddedPlayer(fallbackEmbedUrl)}
          className="absolute right-3 top-3 z-20 inline-flex items-center gap-1.5 rounded-lg border border-white/20 bg-black/75 px-3 py-1.5 text-xs font-medium text-white"
          title="Use the provider's embedded player. Room playback sync may be unavailable."
        >
          <ExternalLink className="h-3.5 w-3.5" />
          Use embedded player
        </button>
      )}

      {/* Non-host local control bar (Volume/Mute, Fullscreen, Request Sync) */}
      {!canControl && !hasError && (
        <div className="absolute inset-x-0 bottom-0 z-20 flex items-center justify-between gap-3 bg-gradient-to-t from-black/90 via-black/60 to-transparent px-4 py-3">
          <div className="flex items-center gap-3">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-500/30 bg-amber-500/15 px-2.5 py-1 text-[11px] font-medium text-amber-200">
              <Lock className="h-3 w-3" />
              Host controls playback
            </span>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleToggleMute}
                aria-label={isMuted ? "Unmute" : "Mute"}
                className="rounded-lg p-1.5 text-zinc-200 hover:bg-white/10 transition cursor-pointer"
              >
                {isMuted || volume === 0 ? (
                  <VolumeX className="h-4 w-4 text-rose-400" />
                ) : (
                  <Volume2 className="h-4 w-4" />
                )}
              </button>
              <input
                type="range"
                min={0}
                max={1}
                step={0.05}
                value={isMuted ? 0 : volume}
                onChange={(e) => handleVolumeChange(Number(e.target.value))}
                aria-label="Volume"
                className="w-20 accent-rose-500 cursor-pointer"
              />
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onRequestSync}
              className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-white/10 hover:bg-white/20 px-2.5 py-1.5 text-xs font-medium text-white transition cursor-pointer"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Request Sync
            </button>
            <button
              type="button"
              onClick={handleFullscreen}
              aria-label="Toggle fullscreen"
              className="rounded-lg border border-white/15 bg-white/10 hover:bg-white/20 p-1.5 text-white transition cursor-pointer"
            >
              <Maximize className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}

      {/* Autoplay blocked overlay */}
      {showAutoplayOverlay && (
        <div className="absolute inset-0 z-30 flex flex-col items-center justify-center bg-black/75 backdrop-blur-sm p-6 text-center">
          <button
            type="button"
            onClick={handleUnlockAutoplay}
            className="inline-flex items-center gap-2.5 rounded-full bg-rose-600 hover:bg-rose-500 px-6 py-3 text-sm font-semibold text-white shadow-xl shadow-rose-950/60 transition cursor-pointer"
          >
            <Volume2 className="h-4 w-4" />
            Click to sync &amp; unmute
          </button>
          <p className="mt-2.5 text-xs text-zinc-400">
            Your browser paused autoplay until you interact with the player.
          </p>
        </div>
      )}

      {/* Error overlay */}
      {hasError && (
        <div className="absolute inset-0 z-30 flex flex-col items-center justify-center bg-black/90 p-6 text-center">
          <AlertCircle className="h-9 w-9 text-rose-400 mb-2.5" />
          <p className="text-sm font-semibold text-white max-w-md">
            {resolvedErrorMessage}
          </p>
          {!hasInvalidUrl && !isWebpageUrl && (
            <button type="button" onClick={() => {
              setErrorInfo(null);
              setRetryNonce((value) => value + 1);
            }} className="mt-4 rounded-lg border border-white/20 bg-white/10 px-4 py-2 text-xs text-white">
              Retry playback
            </button>
          )}
          {canControl && fallbackEmbedUrl && onUseEmbeddedPlayer && (
            <button
              type="button"
              onClick={() => onUseEmbeddedPlayer(fallbackEmbedUrl)}
              className="mt-4 inline-flex items-center gap-2 rounded-lg bg-amber-600 hover:bg-amber-500 px-4 py-2 text-xs font-semibold text-white transition cursor-pointer"
            >
              <ExternalLink className="h-3.5 w-3.5" />
              Switch to Embed Player
            </button>
          )}
        </div>
      )}
    </div>
  );
}
