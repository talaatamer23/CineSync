"use client";

import Link from "next/link";
import { EMBED_URL_PREFIX } from "@/lib/room-utils";
import { useState } from "react";
import {
  Check,
  Clapperboard,
  Copy,
  Crown,
  Link2,
  Lock,
  PanelRightClose,
  PanelRightOpen,
  RefreshCw,
  Unlock,
  Users,
} from "lucide-react";

interface RoomTopBarProps {
  roomId: string;
  viewerCount: number;
  isConnected: boolean;
  isHost: boolean;
  hostOnlyControls: boolean;
  isSidebarOpen: boolean;
  isLoadingVideo?: boolean;
  loadError?: string;
  failedPage?: string;
  onToggleSidebar: () => void;
  onToggleHostOnlyControls: (next: boolean) => void;
  onRequestSync: () => void;
  onLoadVideo: (url: string) => void;
}

export function RoomTopBar({
  roomId,
  viewerCount,
  isConnected,
  isHost,
  hostOnlyControls,
  isSidebarOpen,
  isLoadingVideo = false,
  loadError = "",
  failedPage = "",
  onToggleSidebar,
  onToggleHostOnlyControls,
  onRequestSync,
  onLoadVideo,
}: RoomTopBarProps) {
  const [urlInput, setUrlInput] = useState("");
  const [copied, setCopied] = useState(false);

  const canControl = isHost || !hostOnlyControls;

  const handleCopyInvite = async () => {
    try {
      const inviteUrl = window.location.href;
      await navigator.clipboard.writeText(inviteUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard fallback ignored if blocked
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canControl) return;
    const trimmed = urlInput.trim();
    if (!trimmed) return;
    onLoadVideo(trimmed);
    setUrlInput("");
  };

  return (
    <header className="stained-topbar border-b border-white/10 backdrop-blur-md px-3 sm:px-5 py-2.5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        {/* Left: Brand + Room Badge + Invite + Viewers */}
        <div className="flex flex-wrap items-center gap-2 sm:gap-2.5">
          <Link
            href="/"
            className="flex items-center gap-2 rounded-lg pr-1 text-white hover:opacity-90 transition"
          >
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-gradient-to-br from-rose-500 to-rose-700">
              <Clapperboard className="h-4 w-4 text-white" />
            </div>
            <span className="hidden sm:inline font-semibold tracking-tight">
              CineSync
            </span>
          </Link>

          <div className="hidden md:flex items-center gap-1.5 rounded-lg border border-white/10 bg-white/5 px-2.5 py-1 text-xs font-mono text-zinc-300">
            <span
              className={`h-2 w-2 rounded-full ${
                isConnected ? "bg-emerald-400" : "bg-amber-400 animate-pulse"
              }`}
              title={isConnected ? "Connected" : "Reconnecting..."}
            />
            {roomId}
          </div>

          <button
            type="button"
            onClick={handleCopyInvite}
            className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-white/5 hover:bg-white/10 px-2.5 py-1.5 text-xs font-medium text-zinc-200 transition cursor-pointer"
          >
            {copied ? (
              <>
                <Check className="h-3.5 w-3.5 text-emerald-400" />
                <span className="text-emerald-300">Copied</span>
              </>
            ) : (
              <>
                <Copy className="h-3.5 w-3.5 text-zinc-400" />
                <span>Copy Invite</span>
              </>
            )}
          </button>

          <div className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-white/5 px-2.5 py-1.5 text-xs font-medium text-zinc-300">
            <Users className="h-3.5 w-3.5 text-rose-400" />
            <span>{viewerCount}</span>
          </div>

          {isHost ? (
            <button
              type="button"
              onClick={() => onToggleHostOnlyControls(!hostOnlyControls)}
              title="Toggle whether only the host can control playback and load videos"
              className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition cursor-pointer ${
                hostOnlyControls
                  ? "border-amber-500/40 bg-amber-500/15 text-amber-200 hover:bg-amber-500/25"
                  : "border-emerald-500/40 bg-emerald-500/15 text-emerald-200 hover:bg-emerald-500/25"
              }`}
            >
              <Crown className="h-3.5 w-3.5" />
              {hostOnlyControls ? (
                <>
                  <Lock className="h-3 w-3" />
                  <span className="hidden sm:inline">Host-Only Controls: ON</span>
                  <span className="sm:hidden">Host-Only</span>
                </>
              ) : (
                <>
                  <Unlock className="h-3 w-3" />
                  <span className="hidden sm:inline">Everyone Controls</span>
                  <span className="sm:hidden">Unlocked</span>
                </>
              )}
            </button>
          ) : (
            <>
              {hostOnlyControls && (
                <span className="inline-flex items-center gap-1.5 rounded-lg border border-amber-500/25 bg-amber-500/10 px-2.5 py-1.5 text-xs font-medium text-amber-200">
                  <Lock className="h-3 w-3" />
                  <span className="hidden sm:inline">Host controls playback</span>
                </span>
              )}
              <button
                type="button"
                onClick={onRequestSync}
                title="Sync immediately to the host's current timestamp"
                className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-white/5 hover:bg-white/10 px-2.5 py-1.5 text-xs font-medium text-zinc-200 transition cursor-pointer"
              >
                <RefreshCw className="h-3.5 w-3.5 text-sky-400" />
                <span className="hidden sm:inline">Request Sync</span>
              </button>
            </>
          )}
        </div>

        {/* Center/Right: Video URL Input + Sidebar Toggle */}
        <div className="flex flex-1 items-center justify-end gap-2 min-w-[240px] max-w-2xl">
          <form onSubmit={handleSubmit} className="flex flex-1 items-center gap-2">
            <div className="relative flex-1">
              <Link2 className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-zinc-500" />
              <input
                type="url"
                disabled={!canControl}
                value={urlInput}
                onChange={(e) => setUrlInput(e.target.value)}
                placeholder={
                  canControl
                    ? "Paste MP4, WebM, .m3u8, or YouTube URL..."
                    : "Host controls playback"
                }
                className="w-full rounded-lg border border-white/10 bg-black/50 pl-8 pr-3 py-1.5 text-xs sm:text-sm text-white placeholder:text-zinc-500 focus:border-rose-500/60 focus:outline-none focus:ring-2 focus:ring-rose-500/20 disabled:opacity-50 disabled:cursor-not-allowed transition"
              />
            </div>
            <button
              type="submit"
              disabled={!canControl || isLoadingVideo}
              className="shrink-0 rounded-lg bg-rose-600 hover:bg-rose-500 disabled:bg-zinc-700 disabled:text-zinc-400 disabled:cursor-not-allowed px-3.5 py-1.5 text-xs sm:text-sm font-medium text-white transition cursor-pointer"
            >
              {isLoadingVideo ? "Resolving..." : "Load Video"}
            </button>
          </form>

          <button
            type="button"
            onClick={onToggleSidebar}
            aria-label={isSidebarOpen ? "Collapse sidebar" : "Expand sidebar"}
            className="inline-flex items-center justify-center rounded-lg border border-white/10 bg-white/5 hover:bg-white/10 p-1.5 text-zinc-300 transition cursor-pointer"
          >
            {isSidebarOpen ? (
              <PanelRightClose className="h-4 w-4" />
            ) : (
              <PanelRightOpen className="h-4 w-4" />
            )}
          </button>
        </div>
      </div>
      {loadError && (
        <p className="mt-2 text-xs text-rose-400 text-right">
          {loadError}{" "}
          {/^https?:\/\//i.test(failedPage) && (
            <a href={failedPage} target="_blank" rel="noopener noreferrer" className="underline">
              Open original page
            </a>
          )}
          {canControl && /^https?:\/\//i.test(failedPage) && (
            <button type="button" disabled={isLoadingVideo} onClick={() => onLoadVideo(failedPage)} className="ml-3 underline">
              Retry
            </button>
          )}
          {canControl && /^https?:\/\//i.test(failedPage) && (
            <button type="button" onClick={() => onLoadVideo(EMBED_URL_PREFIX + failedPage)} className="ml-3 underline">
              Try page in room
            </button>
          )}
        </p>
      )}
    </header>
  );
}
