export interface Viewer {
  id: string;
  name: string;
  joinedAt: number;
}

export interface PlayerOption {
  label: string;
  url: string;
}

export interface VideoState {
  url: string;
  isPlaying: boolean;
  currentTime: number;
  playbackRate: number;
  updatedAt: number;
  playerOptions?: PlayerOption[];
  sourcePageUrl?: string;
}

export interface SyncReference {
  currentTime: number;
  isPlaying: boolean;
  playbackRate: number;
  updatedAt: number;
}

export interface ChatMessage {
  id: string;
  type: "chat" | "system";
  senderId?: string;
  senderName: string;
  text: string;
  timestamp: number;
}

export interface RoomState {
  roomId: string;
  hostSocketId: string;
  hostOnlyControls: boolean;
  video: VideoState;
  viewers: Viewer[];
  messages: ChatMessage[];
}

export interface ServerToClientEvents {
  "room:state": (state: RoomState) => void;
  "room:viewers": (viewers: Viewer[]) => void;
  "room:host": (payload: { hostSocketId: string }) => void;
  "room:controls-mode": (payload: { hostOnlyControls: boolean }) => void;
  "room:kicked": (payload: { reason?: string }) => void;
  "video:state": (video: VideoState & { actorName?: string }) => void;
  "sync:reference": (reference: SyncReference) => void;
  "sync:response": (video: VideoState) => void;
  "chat:message": (message: ChatMessage) => void;
}

export interface ClientToServerEvents {
  "room:join": (payload: { roomId: string; name: string }) => void;
  "room:leave": (payload: { roomId: string }) => void;
  "room:toggle-controls": (payload: { roomId: string; hostOnlyControls: boolean }) => void;
  "room:transfer-host": (payload: { roomId: string; targetSocketId: string }) => void;
  "room:kick": (payload: { roomId: string; targetSocketId: string }) => void;
  "video:load": (payload: { roomId: string; url: string; playerOptions?: PlayerOption[]; sourcePageUrl?: string }) => void;
  "video:play": (payload: { roomId: string; currentTime: number }) => void;
  "video:pause": (payload: { roomId: string; currentTime: number }) => void;
  "video:seek": (payload: { roomId: string; currentTime: number }) => void;
  "video:rate": (payload: { roomId: string; playbackRate: number; currentTime: number }) => void;
  "sync-heartbeat": (payload: {
    roomId: string;
    currentTime: number;
    isPlaying: boolean;
    playbackRate: number;
  }) => void;
  "sync:request": (payload: { roomId: string }) => void;
  "chat:send": (payload: { roomId: string; text: string }) => void;
}
