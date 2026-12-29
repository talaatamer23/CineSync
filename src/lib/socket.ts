import { io, type Socket } from "socket.io-client";
import type { ClientToServerEvents, ServerToClientEvents } from "@/types/watch-party";

export type WatchPartySocket = Socket<ServerToClientEvents, ClientToServerEvents>;

export function getSocketUrl(): string {
  if (process.env.NEXT_PUBLIC_SOCKET_URL) {
    return process.env.NEXT_PUBLIC_SOCKET_URL;
  }
  if (typeof window !== "undefined") {
    return `${window.location.protocol}//${window.location.hostname}:3001`;
  }
  return "http://localhost:3001";
}

export function createWatchPartySocket(): WatchPartySocket {
  return io(getSocketUrl(), {
    autoConnect: true,
    transports: ["websocket", "polling"],
  });
}
