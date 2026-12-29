"use client";

import { useEffect, useRef, useState } from "react";
import { Crown, MessageSquare, Send, UserX, Users } from "lucide-react";
import { formatTimestamp } from "@/lib/room-utils";
import type { ChatMessage, Viewer } from "@/types/watch-party";

interface RoomSidebarProps {
  messages: ChatMessage[];
  viewers: Viewer[];
  currentUserId?: string;
  hostSocketId: string;
  isHost: boolean;
  onTransferHost: (targetSocketId: string) => void;
  onKickViewer: (targetSocketId: string) => void;
  onSendMessage: (text: string) => void;
}

export function RoomSidebar({
  messages,
  viewers,
  currentUserId,
  hostSocketId,
  isHost,
  onTransferHost,
  onKickViewer,
  onSendMessage,
}: RoomSidebarProps) {
  const [draft, setDraft] = useState("");
  const endRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages.length]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = draft.trim();
    if (!trimmed) return;
    onSendMessage(trimmed);
    setDraft("");
  };

  return (
    <aside className="stained-sidebar flex h-full w-full lg:w-88 xl:w-96 shrink-0 flex-col border-t lg:border-t-0 lg:border-l border-white/10">
      {/* Participants List */}
      <div className="border-b border-white/10 px-4 py-3">
        <div className="flex items-center justify-between text-xs font-medium text-zinc-400 mb-2">
          <span className="inline-flex items-center gap-1.5 uppercase tracking-wider">
            <Users className="h-3.5 w-3.5 text-rose-400" />
            Participants ({viewers.length})
          </span>
        </div>
        <div className="space-y-1.5 max-h-36 overflow-y-auto pr-1">
          {viewers.map((viewer) => {
            const isSelf = viewer.id === currentUserId;
            const isViewerHost = viewer.id === hostSocketId;
            return (
              <div
                key={viewer.id}
                className={`flex items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-xs ${
                  isSelf
                    ? "border border-rose-500/35 bg-rose-500/10 text-rose-100"
                    : "border border-white/5 bg-white/[0.03] text-zinc-200"
                }`}
              >
                <div className="flex items-center gap-1.5 min-w-0">
                  <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-emerald-400" />
                  {isViewerHost && (
                    <Crown
                      className="h-3.5 w-3.5 shrink-0 text-amber-400"
                      aria-label="Room Host"
                    />
                  )}
                  <span className="truncate font-medium">
                    {viewer.name}
                    {isSelf ? " (you)" : ""}
                  </span>
                </div>

                {isHost && !isSelf && (
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => onTransferHost(viewer.id)}
                      title={`Transfer host to ${viewer.name}`}
                      className="inline-flex items-center gap-1 rounded border border-amber-500/30 bg-amber-500/10 hover:bg-amber-500/20 px-1.5 py-0.5 text-[10px] font-medium text-amber-200 transition cursor-pointer"
                    >
                      <Crown className="h-2.5 w-2.5" />
                      Transfer Host
                    </button>
                    <button
                      type="button"
                      onClick={() => onKickViewer(viewer.id)}
                      title={`Kick ${viewer.name}`}
                      className="inline-flex items-center gap-1 rounded border border-rose-500/30 bg-rose-500/10 hover:bg-rose-500/25 px-1.5 py-0.5 text-[10px] font-medium text-rose-200 transition cursor-pointer"
                    >
                      <UserX className="h-2.5 w-2.5" />
                      Kick
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Chat & System Events Header */}
      <div className="flex items-center gap-2 border-b border-white/10 px-4 py-2.5 text-xs font-medium uppercase tracking-wider text-zinc-400">
        <MessageSquare className="h-3.5 w-3.5 text-rose-400" />
        Live Chat
      </div>

      {/* Messages Feed */}
      <div className="flex-1 overflow-y-auto p-4 space-y-3">
        {messages.length === 0 ? (
          <p className="text-center text-xs text-zinc-500 py-8">
            No messages yet. Say hello to the room!
          </p>
        ) : (
          messages.map((msg) => {
            if (msg.type === "system") {
              return (
                <div
                  key={msg.id}
                  className="flex items-center justify-center gap-2 py-0.5 text-[11px] text-zinc-500"
                >
                  <span className="rounded-full border border-white/5 bg-white/[0.03] px-2.5 py-0.5 text-center">
                    {msg.text} · {formatTimestamp(msg.timestamp)}
                  </span>
                </div>
              );
            }

            const isSelf = msg.senderId === currentUserId;
            return (
              <div
                key={msg.id}
                className={`flex flex-col ${isSelf ? "items-end" : "items-start"}`}
              >
                <div className="flex items-baseline gap-2 mb-1 px-1">
                  <span className="text-[11px] font-medium text-zinc-400">
                    {isSelf ? "You" : msg.senderName}
                  </span>
                  <span className="text-[10px] text-zinc-600">
                    {formatTimestamp(msg.timestamp)}
                  </span>
                </div>
                <div
                  className={`max-w-[85%] rounded-2xl px-3.5 py-2 text-sm break-words ${
                    isSelf
                      ? "bg-rose-600 text-white rounded-br-sm"
                      : "bg-white/10 text-zinc-100 rounded-bl-sm"
                  }`}
                >
                  {msg.text}
                </div>
              </div>
            );
          })
        )}
        <div ref={endRef} />
      </div>

      {/* Message Input */}
      <form
        onSubmit={handleSubmit}
        className="border-t border-white/10 p-3 flex items-center gap-2 bg-[#090a0e]"
      >
        <input
          type="text"
          maxLength={500}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          placeholder="Send a message..."
          className="flex-1 rounded-xl border border-white/10 bg-black/50 px-3.5 py-2 text-sm text-white placeholder:text-zinc-500 focus:border-rose-500/60 focus:outline-none focus:ring-2 focus:ring-rose-500/20 transition"
        />
        <button
          type="submit"
          aria-label="Send message"
          className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-rose-600 hover:bg-rose-500 text-white transition cursor-pointer"
        >
          <Send className="h-4 w-4" />
        </button>
      </form>
    </aside>
  );
}
