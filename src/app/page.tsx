"use client";

import { Suspense, useState, useSyncExternalStore } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { StainedGlassWindow } from "@/components/StainedGlassWindow";
import { getFeaturedSource } from "@/lib/featured-sources";
import {
  AlertTriangle,
  ArrowRight,
  Clapperboard,
  Film,
  Plus,
  Radio,
  Sparkles,
  Tv,
  Play,
  Users,
  X,
} from "lucide-react";
import {
  DISPLAY_NAME_STORAGE_KEY,
  extractRoomId,
  generateRoomId,
} from "@/lib/room-utils";

const emptySubscribe = () => () => {};

function HomePageContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const wasKicked = searchParams.get("kicked") === "1";
  const [dismissedKickNotice, setDismissedKickNotice] = useState(false);

  const storedName = useSyncExternalStore(
    emptySubscribe,
    () => window.localStorage.getItem(DISPLAY_NAME_STORAGE_KEY) ?? "",
    () => ""
  );
  const [nameOverride, setNameOverride] = useState<string | null>(null);
  const displayName = nameOverride ?? storedName;
  const [joinInput, setJoinInput] = useState("");
  const [error, setError] = useState("");

  const persistDisplayName = (name: string) => {
    const cleaned = name.trim();
    if (cleaned) {
      window.localStorage.setItem(DISPLAY_NAME_STORAGE_KEY, cleaned);
    } else {
      window.localStorage.removeItem(DISPLAY_NAME_STORAGE_KEY);
    }
    return cleaned;
  };

  const handleCreateRoom = () => {
    setError("");
    persistDisplayName(displayName);
    const roomId = generateRoomId();
    router.push(`/room/${roomId}`);
  };

  const featured = getFeaturedSource("shuttletv")!;
  const handleTryFeatured = () => {
    persistDisplayName(displayName);
    router.push(`/room/${generateRoomId()}?sample=shuttletv`);
  };

  const handleJoinRoom = (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    const parsedId = extractRoomId(joinInput);
    if (!parsedId) {
      setError("Enter a valid room code (e.g. abc-def-ghi) or invite URL.");
      return;
    }
    persistDisplayName(displayName);
    router.push(`/room/${parsedId}`);
  };

  return (
    <main className="stained-home relative flex-1 flex flex-col items-center justify-center px-4 py-12 overflow-hidden">
      {/* Ambient cinema glow */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 overflow-hidden"
      >
        <div className="absolute -top-40 left-1/2 -translate-x-1/2 h-[420px] w-[720px] rounded-full bg-rose-600/15 blur-[130px]" />
        <div className="absolute bottom-0 right-1/4 h-[300px] w-[480px] rounded-full bg-indigo-600/10 blur-[120px]" />
      </div>

      <div className="relative z-10 w-full max-w-xl space-y-8">
        {wasKicked && !dismissedKickNotice && (
          <div className="flex items-center justify-between gap-3 rounded-xl border border-rose-500/35 bg-rose-500/10 px-4 py-3 text-xs sm:text-sm text-rose-200">
            <div className="flex items-center gap-2.5">
              <AlertTriangle className="h-4 w-4 shrink-0 text-rose-400" />
              <span>You were removed from the room by the host.</span>
            </div>
            <button
              type="button"
              onClick={() => setDismissedKickNotice(true)}
              aria-label="Dismiss notice"
              className="rounded p-1 text-rose-300 hover:bg-rose-500/20 transition cursor-pointer"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}

        {/* Brand Header */}
        <div className="text-center space-y-4">
          <div className="inline-flex items-center gap-2 rounded-full border border-rose-500/25 bg-rose-500/10 px-3.5 py-1 text-xs font-medium text-rose-300">
            <Sparkles className="h-3.5 w-3.5" />
            Real-time synchronized screening rooms
          </div>

          <div className="flex items-center justify-center gap-3">
            <div className="glass-brand-icon flex h-12 w-12 items-center justify-center rounded-2xl shadow-lg">
              <Clapperboard className="h-6 w-6 text-white" />
            </div>
            <h1 className="text-4xl sm:text-5xl font-bold tracking-tight text-white">
              CineSync
            </h1>
          </div>

          <p className="text-sm sm:text-base text-zinc-400 max-w-md mx-auto">
            Paste any MP4, WebM, HLS stream, or YouTube link and watch in lockstep
            with friends — no sign-up required.
          </p>
        </div>

        {/* Main Cinema Card */}
        <StainedGlassWindow />
        <div className="stained-card rounded-2xl border border-white/10 p-6 sm:p-8 shadow-2xl shadow-black/60 space-y-6">
          {/* Display Name */}
          <div className="space-y-2">
            <label
              htmlFor="display-name"
              className="block text-xs font-medium uppercase tracking-wider text-zinc-400"
            >
              Your Display Name
            </label>
            <input
              id="display-name"
              type="text"
              maxLength={32}
              value={displayName}
              onChange={(e) => {
                setNameOverride(e.target.value);
                persistDisplayName(e.target.value);
              }}
              placeholder="e.g. Alex (defaults to Guest)"
              className="w-full rounded-xl border border-white/10 bg-black/40 px-4 py-3 text-sm text-white placeholder:text-zinc-500 focus:border-rose-500/60 focus:outline-none focus:ring-2 focus:ring-rose-500/20 transition"
            />
          </div>

          {/* Create Room CTA */}
          <button
            type="button"
            onClick={handleCreateRoom}
            className="w-full flex items-center justify-center gap-2.5 rounded-xl bg-gradient-to-r from-rose-600 to-rose-500 hover:from-rose-500 hover:to-rose-400 px-5 py-3.5 text-sm font-semibold text-white shadow-lg shadow-rose-950/50 transition cursor-pointer"
          >
            <Plus className="h-4 w-4" />
            Create a Room
          </button>

          <div className="relative flex items-center">
            <div className="flex-grow border-t border-white/10" />
            <span className="mx-3 text-xs uppercase tracking-wider text-zinc-500">
              or join existing
            </span>
            <div className="flex-grow border-t border-white/10" />
          </div>

          {/* Join by Code or URL */}
          <form onSubmit={handleJoinRoom} className="space-y-3">
            <div className="flex flex-col sm:flex-row gap-2.5">
              <input
                type="text"
                value={joinInput}
                onChange={(e) => {
                  setJoinInput(e.target.value);
                  if (error) setError("");
                }}
                placeholder="Paste room code or invite URL"
                className="flex-1 rounded-xl border border-white/10 bg-black/40 px-4 py-3 text-sm text-white placeholder:text-zinc-500 focus:border-rose-500/60 focus:outline-none focus:ring-2 focus:ring-rose-500/20 transition"
              />
              <button
                type="submit"
                className="inline-flex items-center justify-center gap-2 rounded-xl border border-white/15 bg-white/5 hover:bg-white/10 px-5 py-3 text-sm font-medium text-white transition cursor-pointer"
              >
                Join
                <ArrowRight className="h-4 w-4" />
              </button>
            </div>
            {error && <p className="text-xs text-rose-400">{error}</p>}
          </form>
        </div>

        <section className="stained-card rounded-2xl p-4 space-y-3" aria-label="Featured video source">
          <div className="flex items-start gap-3">
            <Play className="h-5 w-5 shrink-0 text-amber-300" />
            <div>
              <h2 className="font-semibold text-white">Featured source · ShuttleTV</h2>
                <p className="text-sm text-zinc-300">{featured.description} CineSrc supports room synchronization when the player is ready.</p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <button type="button" onClick={handleTryFeatured}
              className="rounded-lg bg-rose-600 px-4 py-2 text-sm font-semibold text-white">
              Try ShuttleTV in a room
            </button>
            <a href="https://shuttletv.pk/" target="_blank" rel="noopener noreferrer"
              className="text-sm text-amber-200 underline">Visit ShuttleTV</a>
          </div>
        </section>

        {/* Supported formats footer */}
        <div className="grid grid-cols-3 gap-3 text-center text-xs text-zinc-400">
          <div className="rounded-xl border border-white/5 bg-white/[0.02] p-3 flex flex-col items-center gap-1.5">
            <Film className="h-4 w-4 text-rose-400" />
            <span>MP4 / WebM</span>
          </div>
          <div className="rounded-xl border border-white/5 bg-white/[0.02] p-3 flex flex-col items-center gap-1.5">
            <Radio className="h-4 w-4 text-amber-400" />
            <span>HLS (.m3u8)</span>
          </div>
          <div className="rounded-xl border border-white/5 bg-white/[0.02] p-3 flex flex-col items-center gap-1.5">
            <Tv className="h-4 w-4 text-sky-400" />
            <span>YouTube</span>
          </div>
        </div>

        <p className="flex items-center justify-center gap-1.5 text-xs text-zinc-500">
          <Users className="h-3.5 w-3.5" />
          Ephemeral rooms — automatically cleaned up when everyone leaves
        </p>
      </div>
    </main>
  );
}

export default function HomePage() {
  return (
    <Suspense fallback={<div className="flex-1 bg-[#07070a]" />}>
      <HomePageContent />
    </Suspense>
  );
}
