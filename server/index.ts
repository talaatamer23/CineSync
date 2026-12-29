import { createServer } from "node:http";
import { randomUUID } from "node:crypto";
import { Server } from "socket.io";
import type {
  ChatMessage,
  ClientToServerEvents,
  ServerToClientEvents,
} from "../src/types/watch-party";
import { RoomStore } from "./rooms";
import { getSocketPort } from "./config";

const PORT = getSocketPort(process.env);
const CLIENT_ORIGIN = process.env.CLIENT_ORIGIN || "http://localhost:3000";

const store = new RoomStore();

const httpServer = createServer((req, res) => {
  if (req.url === "/health") {
    res.writeHead(200, { "Content-Type": "application/json" });
    res.end(JSON.stringify({ ok: true, activeRooms: store.getRoomCount() }));
    return;
  }
  res.writeHead(404);
  res.end();
});

const io = new Server<ClientToServerEvents, ServerToClientEvents>(httpServer, {
  cors: {
    origin: [CLIENT_ORIGIN, "http://127.0.0.1:3000"],
    methods: ["GET", "POST"],
  },
});

function createSystemMessage(text: string): ChatMessage {
  return {
    id: randomUUID(),
    type: "system",
    senderName: "System",
    text,
    timestamp: Date.now(),
  };
}

function emitSystemMessage(roomId: string, text: string) {
  const sysMsg = createSystemMessage(text);
  store.appendMessage(roomId, sysMsg);
  io.to(roomId).emit("chat:message", sysMsg);
}

io.on("connection", (socket) => {
  let activeRoomId: string | null = null;
  let activeViewerName = "Guest";

  const leaveCurrentRoom = (emitLeaveMessage = true) => {
    if (!activeRoomId) return;
    const roomId = activeRoomId;
    socket.leave(roomId);
    const { room, removed, promotedHost } = store.removeViewer(roomId, socket.id);
    activeRoomId = null;

    if (room && removed) {
      io.to(roomId).emit("room:viewers", Array.from(room.viewers.values()));
      if (emitLeaveMessage) {
        emitSystemMessage(roomId, `${removed.name} left the party`);
      }
      if (promotedHost) {
        io.to(roomId).emit("room:host", { hostSocketId: promotedHost.id });
        emitSystemMessage(roomId, `${promotedHost.name} is now the host`);
      }
    }
  };

  socket.on("room:join", ({ roomId, name }) => {
    const cleanRoomId = roomId.trim();
    const cleanName = name.trim().slice(0, 32) || "Guest";
    if (!cleanRoomId) return;

    if (activeRoomId && activeRoomId !== cleanRoomId) {
      leaveCurrentRoom();
    }

    activeRoomId = cleanRoomId;
    activeViewerName = cleanName;
    socket.join(cleanRoomId);

    const room = store.addViewer(cleanRoomId, {
      id: socket.id,
      name: cleanName,
      joinedAt: Date.now(),
    });

    socket.emit("room:state", store.serializeRoom(room));
    socket.to(cleanRoomId).emit("room:viewers", Array.from(room.viewers.values()));
    emitSystemMessage(cleanRoomId, `${cleanName} joined the party`);
  });

  socket.on("room:leave", () => {
    leaveCurrentRoom();
  });

  socket.on("room:toggle-controls", ({ roomId, hostOnlyControls }) => {
    if (activeRoomId !== roomId || !store.isHost(roomId, socket.id)) return;
    if (!store.setHostOnlyControls(roomId, Boolean(hostOnlyControls))) return;

    io.to(roomId).emit("room:controls-mode", {
      hostOnlyControls: Boolean(hostOnlyControls),
    });
    emitSystemMessage(
      roomId,
      hostOnlyControls
        ? `${activeViewerName} enabled Host-Only Controls`
        : `${activeViewerName} allowed everyone to control playback`
    );
  });

  socket.on("room:transfer-host", ({ roomId, targetSocketId }) => {
    if (activeRoomId !== roomId || !store.isHost(roomId, socket.id)) return;
    if (targetSocketId === socket.id) return;

    const target = store.transferHost(roomId, targetSocketId);
    if (!target) return;

    io.to(roomId).emit("room:host", { hostSocketId: target.id });
    emitSystemMessage(roomId, `${target.name} is now the host`);
  });

  socket.on("room:kick", ({ roomId, targetSocketId }) => {
    if (activeRoomId !== roomId || !store.isHost(roomId, socket.id)) return;
    if (targetSocketId === socket.id) return;

    const targetSocket = io.sockets.sockets.get(targetSocketId);
    const { room, removed } = store.removeViewer(roomId, targetSocketId);
    if (!removed) return;

    if (targetSocket) {
      targetSocket.emit("room:kicked", {
        reason: "You were removed from the room by the host.",
      });
      targetSocket.leave(roomId);
      targetSocket.disconnect(true);
    }

    if (room) {
      io.to(roomId).emit("room:viewers", Array.from(room.viewers.values()));
    }
    emitSystemMessage(roomId, `${removed.name} was kicked by the host`);
  });

  socket.on("video:load", ({ roomId, url, playerOptions, sourcePageUrl }) => {
    const cleanUrl = url.trim();
    if (!cleanUrl || activeRoomId !== roomId) return;
    if (!store.canControlPlayback(roomId, socket.id)) return;

    const updated = store.updateVideo(roomId, {
      url: cleanUrl,
      isPlaying: false,
      currentTime: 0,
      playbackRate: 1,
      playerOptions: Array.isArray(playerOptions) ? playerOptions : [],
      sourcePageUrl,
    });
    if (!updated) return;

    io.to(roomId).emit("video:state", { ...updated, actorName: activeViewerName });
    emitSystemMessage(roomId, `${activeViewerName} loaded a new video`);
  });

  socket.on("video:play", ({ roomId, currentTime }) => {
    if (activeRoomId !== roomId) return;
    if (!store.canControlPlayback(roomId, socket.id)) return;

    const updated = store.updateVideo(roomId, {
      isPlaying: true,
      currentTime: Math.max(0, currentTime),
    });
    if (!updated) return;

    socket.to(roomId).emit("video:state", { ...updated, actorName: activeViewerName });
  });

  socket.on("video:pause", ({ roomId, currentTime }) => {
    if (activeRoomId !== roomId) return;
    if (!store.canControlPlayback(roomId, socket.id)) return;

    const updated = store.updateVideo(roomId, {
      isPlaying: false,
      currentTime: Math.max(0, currentTime),
    });
    if (!updated) return;

    socket.to(roomId).emit("video:state", { ...updated, actorName: activeViewerName });
  });

  socket.on("video:seek", ({ roomId, currentTime }) => {
    if (activeRoomId !== roomId) return;
    if (!store.canControlPlayback(roomId, socket.id)) return;

    const room = store.getRoom(roomId);
    if (!room) return;

    const updated = store.updateVideo(roomId, {
      currentTime: Math.max(0, currentTime),
      isPlaying: room.video.isPlaying,
    });
    if (!updated) return;

    socket.to(roomId).emit("video:state", { ...updated, actorName: activeViewerName });
  });

  socket.on("video:rate", ({ roomId, playbackRate, currentTime }) => {
    if (activeRoomId !== roomId) return;
    if (!store.canControlPlayback(roomId, socket.id)) return;

    const safeRate = Math.min(4, Math.max(0.25, Number(playbackRate) || 1));
    const updated = store.updateVideo(roomId, {
      playbackRate: safeRate,
      currentTime: Math.max(0, currentTime),
    });
    if (!updated) return;

    socket.to(roomId).emit("video:state", { ...updated, actorName: activeViewerName });
  });

  socket.on("sync-heartbeat", ({ roomId, currentTime, isPlaying, playbackRate }) => {
    if (activeRoomId !== roomId || !store.isHost(roomId, socket.id)) return;
    const room = store.getRoom(roomId);
    if (!room || !room.video.url) return;

    const safeRate = Math.min(4, Math.max(0.25, Number(playbackRate) || 1));
    const updated = store.updateVideo(roomId, {
      currentTime: Math.max(0, currentTime),
      isPlaying: Boolean(isPlaying),
      playbackRate: safeRate,
    });
    if (!updated) return;

    socket.to(roomId).emit("sync:reference", {
      currentTime: updated.currentTime,
      isPlaying: updated.isPlaying,
      playbackRate: updated.playbackRate,
      updatedAt: updated.updatedAt,
    });
  });

  socket.on("sync:request", ({ roomId }) => {
    if (activeRoomId !== roomId) return;
    const room = store.getRoom(roomId);
    if (!room) return;

    const effective = store.getEffectiveVideoState(room);
    socket.emit("sync:response", effective);
  });

  socket.on("chat:send", ({ roomId, text }) => {
    if (activeRoomId !== roomId) return;
    const cleanText = text.trim().slice(0, 500);
    if (!cleanText) return;

    const message: ChatMessage = {
      id: randomUUID(),
      type: "chat",
      senderId: socket.id,
      senderName: activeViewerName,
      text: cleanText,
      timestamp: Date.now(),
    };

    store.appendMessage(roomId, message);
    io.to(roomId).emit("chat:message", message);
  });

  socket.on("disconnect", () => {
    // Only emit leave message if the viewer wasn't already removed (e.g. kicked)
    const room = activeRoomId ? store.getRoom(activeRoomId) : undefined;
    const stillPresent = Boolean(room && room.viewers.has(socket.id));
    leaveCurrentRoom(stillPresent);
  });
});

httpServer.listen(PORT, () => {
  const address = httpServer.address();
  const listeningPort = address && typeof address !== "string" ? address.port : PORT;
  console.log(`[socket] Watch Party server listening on http://localhost:${listeningPort}`);
});
