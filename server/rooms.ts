import type { ChatMessage, RoomState, VideoState, Viewer } from "../src/types/watch-party";

export interface InternalRoom {
  roomId: string;
  hostSocketId: string;
  hostOnlyControls: boolean;
  video: VideoState;
  viewers: Map<string, Viewer>;
  messages: ChatMessage[];
  cleanupTimer?: ReturnType<typeof setTimeout>;
}

const MAX_MESSAGES = 100;
const EMPTY_ROOM_GRACE_MS = 15_000;

export class RoomStore {
  private rooms = new Map<string, InternalRoom>();

  getOrCreateRoom(roomId: string, initialHostId = ""): InternalRoom {
    let room = this.rooms.get(roomId);
    if (!room) {
      room = {
        roomId,
        hostSocketId: initialHostId,
        hostOnlyControls: true,
        video: {
          url: "",
          isPlaying: false,
          currentTime: 0,
          playbackRate: 1,
          updatedAt: Date.now(),
        },
        viewers: new Map(),
        messages: [],
      };
      this.rooms.set(roomId, room);
    }

    if (room.cleanupTimer) {
      clearTimeout(room.cleanupTimer);
      room.cleanupTimer = undefined;
    }

    return room;
  }

  getRoom(roomId: string): InternalRoom | undefined {
    return this.rooms.get(roomId);
  }

  addViewer(roomId: string, viewer: Viewer): InternalRoom {
    const room = this.getOrCreateRoom(roomId, viewer.id);
    if (!room.hostSocketId || !room.viewers.has(room.hostSocketId)) {
      room.hostSocketId = viewer.id;
    }
    room.viewers.set(viewer.id, viewer);
    return room;
  }

  removeViewer(
    roomId: string,
    viewerId: string
  ): { room?: InternalRoom; removed?: Viewer; promotedHost?: Viewer } {
    const room = this.rooms.get(roomId);
    if (!room) return {};

    const removed = room.viewers.get(viewerId);
    if (!removed) return { room };

    room.viewers.delete(viewerId);

    let promotedHost: Viewer | undefined;
    if (room.hostSocketId === viewerId) {
      const oldestRemaining = Array.from(room.viewers.values()).sort(
        (a, b) => a.joinedAt - b.joinedAt
      )[0];
      if (oldestRemaining) {
        room.hostSocketId = oldestRemaining.id;
        promotedHost = oldestRemaining;
      } else {
        room.hostSocketId = "";
      }
    }

    if (room.viewers.size === 0) {
      room.cleanupTimer = setTimeout(() => {
        const current = this.rooms.get(roomId);
        if (current && current.viewers.size === 0) {
          this.rooms.delete(roomId);
          console.log(`[rooms] Cleaned up empty room "${roomId}"`);
        }
      }, EMPTY_ROOM_GRACE_MS);
    }

    return { room, removed, promotedHost };
  }

  canControlPlayback(roomId: string, socketId: string): boolean {
    const room = this.rooms.get(roomId);
    if (!room || !room.viewers.has(socketId)) return false;
    if (!room.hostOnlyControls) return true;
    return room.hostSocketId === socketId;
  }

  isHost(roomId: string, socketId: string): boolean {
    const room = this.rooms.get(roomId);
    return Boolean(room && room.hostSocketId === socketId);
  }

  setHostOnlyControls(roomId: string, hostOnlyControls: boolean): boolean {
    const room = this.rooms.get(roomId);
    if (!room) return false;
    room.hostOnlyControls = hostOnlyControls;
    return true;
  }

  transferHost(roomId: string, targetSocketId: string): Viewer | undefined {
    const room = this.rooms.get(roomId);
    if (!room) return undefined;
    const target = room.viewers.get(targetSocketId);
    if (!target) return undefined;
    room.hostSocketId = targetSocketId;
    return target;
  }

  updateVideo(roomId: string, patch: Partial<VideoState>): VideoState | undefined {
    const room = this.rooms.get(roomId);
    if (!room) return undefined;

    room.video = {
      ...room.video,
      ...patch,
      updatedAt: Date.now(),
    };
    return this.getEffectiveVideoState(room);
  }

  appendMessage(roomId: string, message: ChatMessage): ChatMessage | undefined {
    const room = this.rooms.get(roomId);
    if (!room) return undefined;

    room.messages.push(message);
    if (room.messages.length > MAX_MESSAGES) {
      room.messages.splice(0, room.messages.length - MAX_MESSAGES);
    }
    return message;
  }

  getEffectiveVideoState(room: InternalRoom): VideoState {
    const { video } = room;
    if (!video.isPlaying || !video.url) {
      return { ...video };
    }
    const elapsedSeconds = Math.max(0, (Date.now() - video.updatedAt) / 1000);
    return {
      ...video,
      currentTime: video.currentTime + elapsedSeconds * (video.playbackRate || 1),
      updatedAt: Date.now(),
    };
  }

  serializeRoom(room: InternalRoom): RoomState {
    return {
      roomId: room.roomId,
      hostSocketId: room.hostSocketId,
      hostOnlyControls: room.hostOnlyControls,
      video: this.getEffectiveVideoState(room),
      viewers: Array.from(room.viewers.values()),
      messages: [...room.messages],
    };
  }

  getRoomCount(): number {
    return this.rooms.size;
  }
}
