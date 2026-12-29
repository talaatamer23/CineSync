"use client";

import { useEffect, useState } from "react";
import { formatPlaybackTime, parsePlaybackTime } from "@/lib/playback-clock";
import { getPlaybackTarget } from "@/lib/playback-clock";
import type { VideoState } from "@/types/watch-party";

interface EmbedRoomClockProps {
  video: VideoState;
  canControl: boolean;
  onPlay: (time: number) => void;
  onPause: (time: number) => void;
  onSeek: (time: number) => void;
}

/** Embedded players cannot expose their playback state to the room. */
export function EmbedRoomClock({ video, canControl, onPlay, onPause, onSeek }: EmbedRoomClockProps) {
  const [now, setNow] = useState(() => Date.now());
  const [draft, setDraft] = useState("");
  const [invalid, setInvalid] = useState(false);
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);
  const time = getPlaybackTarget(video, now);

  return (
    <section aria-label="Manual room clock" className="mt-3 flex flex-wrap items-center gap-3 rounded-xl border border-white/15 bg-zinc-900 p-3 text-sm text-zinc-200">
      <div className="mr-auto">
        <div className="font-semibold">Room clock <span className="font-mono">{formatPlaybackTime(time)}</span></div>
        <p className="text-xs text-zinc-400">Each viewer must match this time and play or pause inside the embedded player.</p>
      </div>
      {canControl && (
        <>
          <button type="button" onClick={() => video.isPlaying ? onPause(time) : onPlay(time)}
            className="rounded-lg bg-rose-700 px-3 py-1.5 font-medium text-white">
            {video.isPlaying ? "Pause room clock" : "Start room clock"}
          </button>
          <form className="flex items-center gap-2" onSubmit={(event) => {
            event.preventDefault();
            const next = parsePlaybackTime(draft);
            setInvalid(next === null);
            if (next !== null) {
              onSeek(next);
              setDraft("");
            }
          }}>
            <input aria-label="Room timestamp" placeholder="MM:SS" value={draft}
              onChange={(event) => { setDraft(event.target.value); setInvalid(false); }}
              className="w-20 rounded bg-black px-2 py-1.5" />
            <button type="submit" className="rounded bg-zinc-700 px-3 py-1.5">Set time</button>
          </form>
          {invalid && <span role="alert" className="text-rose-300">Enter seconds, MM:SS or HH:MM:SS.</span>}
        </>
      )}
    </section>
  );
}
