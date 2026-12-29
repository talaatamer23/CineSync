"use client";

import { Suspense, useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { useParams, useRouter } from "next/navigation";
import { RoomSidebar } from "@/components/RoomSidebar";
import { RoomTopBar } from "@/components/RoomTopBar";
import { VideoPlayer } from "@/components/VideoPlayer";
import { EmbedRoomClock } from "@/components/EmbedRoomClock";
import { getCineSrcEmbedUrl } from "@/lib/cinesrc-player";
import { getFeaturedSource } from "@/lib/featured-sources";
import { isRoomReset } from "@/lib/playback-diagnostics";
import {
  DISPLAY_NAME_STORAGE_KEY,
  EMBED_URL_PREFIX,
  normalizeYouTubeUrl,
  shouldExtractFromWebpage,
} from "@/lib/room-utils";
import { createWatchPartySocket, type WatchPartySocket } from "@/lib/socket";
import type {
  ChatMessage,
  PlayerOption,
  SyncReference,
  VideoState,
  Viewer,
} from "@/types/watch-party";

const INITIAL_VIDEO: VideoState = {
  url: "",
  isPlaying: false,
  currentTime: 0,
  playbackRate: 1,
  updatedAt: 0,
};

const emptySubscribe = () => () => {};
let latchedClientName: string | null = null;

function readInitialDisplayName(): string {
  if (latchedClientName !== null) return latchedClientName;
  const saved = window.localStorage.getItem(DISPLAY_NAME_STORAGE_KEY)?.trim() ?? "";
  if (saved) {
    latchedClientName = saved;
  }
  return saved;
}

function RoomPageContent() {
  const params = useParams<{ roomId: string }>();
  const router = useRouter();
  const roomId = params?.roomId || "";

  const socketRef = useRef<WatchPartySocket | null>(null);
  const lastRoomVideoRef = useRef("");
  const featuredHandledRef = useRef(false);
  const [hasConnected, setHasConnected] = useState(false);
  const [roomResetNotice, setRoomResetNotice] = useState(false);
  const [socketId, setSocketId] = useState<string | undefined>(undefined);
  const [isConnected, setIsConnected] = useState(false);

  const storedName = useSyncExternalStore(
    emptySubscribe,
    readInitialDisplayName,
    () => null
  );
  const [sessionName, setSessionName] = useState<string | null>(null);
  const displayName = sessionName ?? (storedName || "");
  const needsNamePrompt = storedName !== null && !displayName;
  const [nameDraft, setNameDraft] = useState("");

  const [hostSocketId, setHostSocketId] = useState<string>("");
  const [hostOnlyControls, setHostOnlyControls] = useState<boolean>(true);
  const [video, setVideo] = useState<VideoState>(INITIAL_VIDEO);
  const [remoteSyncNonce, setRemoteSyncNonce] = useState(0);
  const [requestedSyncNonce, setRequestedSyncNonce] = useState(0);
  const [fallbackEmbedUrl, setFallbackEmbedUrl] = useState<string | null>(null);
  const [isLoadingVideo, setIsLoadingVideo] = useState(false);
  const [loadError, setLoadError] = useState("");
  const [failedPage, setFailedPage] = useState("");
  const [syncReference, setSyncReference] = useState<SyncReference | null>(null);
  const [viewers, setViewers] = useState<Viewer[]>([]);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [isSidebarOpen, setIsSidebarOpen] = useState(true);

  const isHost = Boolean(socketId && hostSocketId === socketId);
  const canControl = isHost || !hostOnlyControls;

  useEffect(() => {
    if (!roomId || !displayName) return;

    const socket = createWatchPartySocket();
    socketRef.current = socket;

    socket.on("connect", () => {
      setIsConnected(true);
      setHasConnected(true);
      setSocketId(socket.id);
      socket.emit("room:join", { roomId, name: displayName });
    });

    socket.on("disconnect", () => {
      setIsConnected(false);
    });

    socket.on("room:state", (state) => {
      if (isRoomReset(lastRoomVideoRef.current, state.video.url)) setRoomResetNotice(true);
      lastRoomVideoRef.current = state.video.url;
      setHostSocketId(state.hostSocketId);
      setHostOnlyControls(state.hostOnlyControls);
      setVideo({ ...state.video, updatedAt: Date.now() });
      setSyncReference(null);
      setRemoteSyncNonce((n) => n + 1);
      setViewers(state.viewers);
      setMessages(state.messages);
      if (!featuredHandledRef.current) {
        featuredHandledRef.current = true;
        const sample = getFeaturedSource(new URLSearchParams(window.location.search).get("sample") ?? "");
        if (sample && state.hostSocketId === socket.id && !state.video.url) {
          socket.emit("video:load", {
            roomId,
            url: sample.embedUrl ? EMBED_URL_PREFIX + sample.embedUrl : sample.url,
            sourcePageUrl: sample.embedUrl ? sample.url : undefined,
          });
        }
      }
    });

    socket.on("room:viewers", (nextViewers) => {
      setViewers(nextViewers);
    });

    socket.on("room:host", ({ hostSocketId: nextHostId }) => {
      setHostSocketId(nextHostId);
    });

    socket.on("room:controls-mode", ({ hostOnlyControls: nextMode }) => {
      setHostOnlyControls(nextMode);
    });

    socket.on("room:kicked", () => {
      socket.disconnect();
      router.replace("/?kicked=1");
    });

    socket.on("video:state", (nextVideo) => {
      lastRoomVideoRef.current = nextVideo.url;
      setSyncReference(null);
      setVideo({
        ...nextVideo,
        url: nextVideo.url,
        isPlaying: nextVideo.isPlaying,
        currentTime: nextVideo.currentTime,
        playbackRate: nextVideo.playbackRate || 1,
        updatedAt: Date.now(),
      });
      setRemoteSyncNonce((n) => n + 1);
    });

    socket.on("sync:response", (state) => {
      const received = { ...state, updatedAt: Date.now() };
      lastRoomVideoRef.current = received.url;
      setVideo(received);
      setSyncReference(received);
      setRequestedSyncNonce((n) => n + 1);
    });

    socket.on("sync:reference", (refState) => {
      const received = { ...refState, updatedAt: Date.now() };
      setSyncReference(received);
      setVideo((previous) => previous.url ? {
        ...previous,
        currentTime: received.currentTime,
        isPlaying: received.isPlaying,
        playbackRate: received.playbackRate,
        updatedAt: received.updatedAt,
      } : previous);
    });

    socket.on("chat:message", (msg) => {
      setMessages((prev) => [...prev.slice(-99), msg]);
    });

    return () => {
      socket.emit("room:leave", { roomId });
      socket.disconnect();
      socketRef.current = null;
    };
  }, [roomId, displayName, router]);

  const handleConfirmName = (e: React.FormEvent) => {
    e.preventDefault();
    const finalName = nameDraft.trim() || "Guest";
    latchedClientName = finalName;
    window.localStorage.setItem(DISPLAY_NAME_STORAGE_KEY, finalName);
    setSessionName(finalName);
  };

  const handleLoadVideo = async (rawUrl: string) => {
    if (!canControl) return;
    setLoadError("");
    setFailedPage("");
    let finalUrl = normalizeYouTubeUrl(rawUrl.trim()) ?? rawUrl.trim();
    if (!finalUrl) return;
    let playerOptions: PlayerOption[] = [];
    let sourcePageUrl: string | undefined;

    if (shouldExtractFromWebpage(finalUrl)) {
      setIsLoadingVideo(true);
      setFallbackEmbedUrl(null);
      try {
        const res = await fetch(
          `/api/extract-video?url=${encodeURIComponent(finalUrl)}`
        );
        const data = (await res.json()) as {
          ok: boolean;
          kind?: "stream" | "embed";
          url?: string;
          embedUrl?: string;
          playerOptions?: PlayerOption[];
          error?: string;
        };

        if (!data.ok || !data.url) {
          setFailedPage(finalUrl);
          setLoadError(
            data.error || "Could not find a playable video on that webpage."
          );
          setIsLoadingVideo(false);
          return;
        }

        if (data.kind === "embed") {
          finalUrl = `${EMBED_URL_PREFIX}${data.url}`;
        } else {
          finalUrl = data.url;
          setFallbackEmbedUrl(data.embedUrl ?? null);
        }
        playerOptions = data.playerOptions ?? [];
        sourcePageUrl = rawUrl.trim();
      } catch {
        setFailedPage(finalUrl);
        setLoadError("Failed to inspect webpage URL.");
        setIsLoadingVideo(false);
        return;
      } finally {
        setIsLoadingVideo(false);
      }
    } else {
      setFallbackEmbedUrl(null);
    }

    setVideo({
      url: finalUrl,
      isPlaying: false,
      currentTime: 0,
      playbackRate: 1,
      updatedAt: Date.now(),
      playerOptions,
      sourcePageUrl,
    });
    socketRef.current?.emit("video:load", { roomId, url: finalUrl, playerOptions, sourcePageUrl });
  };

  const handleSelectPlayer = (url: string) => {
    if (!canControl || !video.playerOptions?.some((option) => option.url === url)) return;
    const nextUrl = EMBED_URL_PREFIX + url;
    setFallbackEmbedUrl(null);
    setVideo({ ...video, url: nextUrl, isPlaying: false, currentTime: 0, playbackRate: 1, updatedAt: Date.now() });
    socketRef.current?.emit("video:load", {
      roomId, url: nextUrl, playerOptions: video.playerOptions, sourcePageUrl: video.sourcePageUrl,
    });
  };

  const handleUseEmbeddedPlayer = (url: string) => {
    if (!canControl) return;
    const existing = video.playerOptions ?? [];
    const playerOptions = existing.some((option) => option.url === url)
      ? existing : [...existing, { label: "Embedded player", url }];
    const nextUrl = EMBED_URL_PREFIX + url;
    setFallbackEmbedUrl(null);
    setVideo({ ...video, url: nextUrl, playerOptions, isPlaying: false, currentTime: 0, playbackRate: 1, updatedAt: Date.now() });
    socketRef.current?.emit("video:load", {
      roomId, url: nextUrl, playerOptions, sourcePageUrl: video.sourcePageUrl,
    });
  };

  const handlePlay = (currentTime: number) => {
    if (!canControl) return;
    setVideo((prev) => ({
      ...prev,
      isPlaying: true,
      currentTime,
      updatedAt: Date.now(),
    }));
    socketRef.current?.emit("video:play", { roomId, currentTime });
  };

  const handlePause = (currentTime: number) => {
    if (!canControl) return;
    setVideo((prev) => ({
      ...prev,
      isPlaying: false,
      currentTime,
      updatedAt: Date.now(),
    }));
    socketRef.current?.emit("video:pause", { roomId, currentTime });
  };

  const handleSeek = (currentTime: number) => {
    if (!canControl) return;
    setVideo((prev) => ({
      ...prev,
      currentTime,
      updatedAt: Date.now(),
    }));
    socketRef.current?.emit("video:seek", { roomId, currentTime });
  };

  const handleRateChange = (playbackRate: number, currentTime: number) => {
    if (!canControl) return;
    setVideo((prev) => ({
      ...prev,
      playbackRate,
      currentTime,
      updatedAt: Date.now(),
    }));
    socketRef.current?.emit("video:rate", { roomId, playbackRate, currentTime });
  };

  const handleHeartbeat = useCallback(
    (state: { currentTime: number; isPlaying: boolean; playbackRate: number }) => {
      socketRef.current?.emit("sync-heartbeat", {
        roomId,
        ...state,
      });
    },
    [roomId]
  );

  const handleRequestSync = useCallback(() => {
    socketRef.current?.emit("sync:request", { roomId });
  }, [roomId]);

  const handleToggleHostOnlyControls = (next: boolean) => {
    if (!isHost) return;
    socketRef.current?.emit("room:toggle-controls", {
      roomId,
      hostOnlyControls: next,
    });
  };

  const handleTransferHost = (targetSocketId: string) => {
    if (!isHost) return;
    socketRef.current?.emit("room:transfer-host", { roomId, targetSocketId });
  };

  const handleKickViewer = (targetSocketId: string) => {
    if (!isHost) return;
    socketRef.current?.emit("room:kick", { roomId, targetSocketId });
  };

  const handleSendMessage = (text: string) => {
    socketRef.current?.emit("chat:send", { roomId, text });
  };

  return (
    <div className="stained-room flex h-screen flex-col text-zinc-100 overflow-hidden">
      <RoomTopBar
        roomId={roomId}
        viewerCount={viewers.length}
        isConnected={isConnected}
        isHost={isHost}
        hostOnlyControls={hostOnlyControls}
        isSidebarOpen={isSidebarOpen}
        isLoadingVideo={isLoadingVideo}
        loadError={loadError}
        failedPage={failedPage}
        onToggleSidebar={() => setIsSidebarOpen((open) => !open)}
        onToggleHostOnlyControls={handleToggleHostOnlyControls}
        onRequestSync={handleRequestSync}
        onLoadVideo={handleLoadVideo}
      />
      {hasConnected && !isConnected && (
        <div role="status" className="bg-amber-950 px-4 py-2 text-sm text-amber-100">
          Connection lost. Reconnecting to the room…
        </div>
      )}
      {roomResetNotice && (
        <div role="status" className="flex items-center justify-between gap-3 bg-amber-950 px-4 py-2 text-sm text-amber-100">
          <span>The room video was lost while disconnected. The host can load it again.</span>
          <button type="button" onClick={() => setRoomResetNotice(false)} className="underline">Dismiss</button>
        </div>
      )}

      <div className="flex flex-1 flex-col lg:flex-row min-h-0 overflow-hidden">
        <main className="flex-1 p-3 sm:p-4 lg:p-5 min-h-[260px] min-w-0 flex items-center justify-center bg-[#07070a]">
          <div className="w-full max-w-6xl">
            {(Boolean(video.playerOptions?.length) || video.sourcePageUrl) && (
              <div className="mb-2 flex flex-wrap items-center gap-3 text-xs text-zinc-300">
                {!!video.playerOptions?.length && canControl && (
                  <label className="flex items-center gap-2">
                    Player server
                    <select
                      aria-label="Player server"
                      value={video.playerOptions.find((option) => video.url === EMBED_URL_PREFIX + option.url)?.url ?? ""}
                      onChange={(event) => handleSelectPlayer(event.target.value)}
                      className="rounded-lg border border-white/20 bg-zinc-900 px-2 py-1 text-white"
                    >
                      <option value="" disabled>Choose embedded player</option>
                      {video.playerOptions.map((option) => <option key={option.url} value={option.url}>{option.label}</option>)}
                    </select>
                  </label>
                )}
                {video.sourcePageUrl && /^https?:\/\//i.test(video.sourcePageUrl) && (
                  <a href={video.sourcePageUrl} target="_blank" rel="noopener noreferrer" className="underline">Open original page</a>
                )}
              </div>
            )}
          <div className="aspect-video max-h-[calc(100vh-7.5rem)]">
            <VideoPlayer
              video={video}
              remoteSyncNonce={remoteSyncNonce}
              requestedSyncNonce={requestedSyncNonce}
              syncReference={syncReference}
              fallbackEmbedUrl={fallbackEmbedUrl}
              isHost={isHost}
              canControl={canControl}
              onPlay={handlePlay}
              onPause={handlePause}
              onSeek={handleSeek}
              onRateChange={handleRateChange}
              onHeartbeat={handleHeartbeat}
              onRequestSync={handleRequestSync}
              onQuickLoad={handleLoadVideo}
              onUseEmbeddedPlayer={handleUseEmbeddedPlayer}
            />
          </div>
          {video.url.startsWith(EMBED_URL_PREFIX) &&
            !getCineSrcEmbedUrl(video.url.slice(EMBED_URL_PREFIX.length)) && (
            <EmbedRoomClock video={video} canControl={canControl}
              onPlay={handlePlay} onPause={handlePause} onSeek={handleSeek} />
          )}
          </div>
        </main>

        {isSidebarOpen && (
          <div className="h-[42vh] lg:h-full shrink-0">
            <RoomSidebar
              messages={messages}
              viewers={viewers}
              currentUserId={socketId}
              hostSocketId={hostSocketId}
              isHost={isHost}
              onTransferHost={handleTransferHost}
              onKickViewer={handleKickViewer}
              onSendMessage={handleSendMessage}
            />
          </div>
        )}
      </div>

      {/* Display name modal for direct invite-link visitors */}
      {needsNamePrompt && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4">
          <form
            onSubmit={handleConfirmName}
            className="w-full max-w-sm rounded-2xl border border-white/10 bg-[#0e0f15] p-6 shadow-2xl space-y-4"
          >
            <div>
              <h2 className="text-lg font-semibold text-white">
                Join Screening Room
              </h2>
              <p className="mt-1 text-xs text-zinc-400">
                Choose a display name for room{" "}
                <span className="font-mono text-zinc-200">{roomId}</span>
              </p>
            </div>
            <input
              type="text"
              autoFocus
              maxLength={32}
              value={nameDraft}
              onChange={(e) => setNameDraft(e.target.value)}
              placeholder="Your name (or leave blank for Guest)"
              className="w-full rounded-xl border border-white/10 bg-black/50 px-4 py-2.5 text-sm text-white placeholder:text-zinc-500 focus:border-rose-500/60 focus:outline-none focus:ring-2 focus:ring-rose-500/20"
            />
            <button
              type="submit"
              className="w-full rounded-xl bg-rose-600 hover:bg-rose-500 py-2.5 text-sm font-semibold text-white transition cursor-pointer"
            >
              Enter Room
            </button>
          </form>
        </div>
      )}
    </div>
  );
}

export default function RoomPage() {
  return (
    <Suspense
      fallback={
        <div className="flex h-screen items-center justify-center bg-[#07070a] text-sm text-zinc-400">
          Loading screening room...
        </div>
      }
    >
      <RoomPageContent />
    </Suspense>
  );
}
