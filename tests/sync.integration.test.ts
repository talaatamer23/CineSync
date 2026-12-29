import test from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { io, type Socket } from "socket.io-client";
import type { ClientToServerEvents, ServerToClientEvents } from "../src/types/watch-party";

type Client = Socket<ServerToClientEvents, ClientToServerEvents>;

function nextEvent<T>(socket: Client, event: keyof ServerToClientEvents): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      socket.off(event, receive);
      reject(new Error(`Timed out waiting for ${event}`));
    }, 8000);
    function receive(value: unknown) {
      clearTimeout(timer);
      socket.off(event, receive);
      resolve(value as T);
    }
    socket.on(event, receive);
  });
}

test("room playback commands and heartbeats reach another client", async () => {
  const server = spawn(process.execPath, ["--import", "tsx", "server/index.ts"], {
    env: { ...process.env, SOCKET_PORT: "0" },
    stdio: ["ignore", "pipe", "pipe"],
  });
  let host: Client | undefined;
  let guest: Client | undefined;
  try {
    const port = await new Promise<number>((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error("Socket server did not start")), 10000);
      server.stdout.on("data", (chunk: Buffer) => {
        const match = chunk.toString().match(/server listening on http:\/\/localhost:(\d+)/);
        if (match) { clearTimeout(timer); resolve(Number(match[1])); }
      });
      server.once("error", (error) => { clearTimeout(timer); reject(error); });
      server.once("exit", (code) => { clearTimeout(timer); reject(new Error(`Server exited: ${code}`)); });
    });
    const connect = () => io(`http://127.0.0.1:${port}`, { forceNew: true }) as Client;
    host = connect();
    guest = connect();
    const hostJoined = nextEvent(host, "room:state");
    host.emit("room:join", { roomId: "sync-test", name: "Host" });
    await hostJoined;
    const guestJoined = nextEvent(guest, "room:state");
    guest.emit("room:join", { roomId: "sync-test", name: "Guest" });
    await guestJoined;

    const loaded = nextEvent<{ url: string }>(guest, "video:state");
    host.emit("video:load", { roomId: "sync-test", url: "https://example.com/test.mp4" });
    assert.equal((await loaded).url, "https://example.com/test.mp4");
    const played = nextEvent<{ isPlaying: boolean; currentTime: number }>(guest, "video:state");
    host.emit("video:play", { roomId: "sync-test", currentTime: 12 });
    const playing = await played;
    assert.equal(playing.isPlaying, true);
    assert.equal(playing.currentTime, 12);
    const heartbeat = nextEvent<{ currentTime: number }>(guest, "sync:reference");
    host.emit("sync-heartbeat", { roomId: "sync-test", currentTime: 15, isPlaying: true, playbackRate: 1 });
    assert.ok((await heartbeat).currentTime >= 15);
    const paused = nextEvent<{ isPlaying: boolean; currentTime: number }>(guest, "video:state");
    host.emit("video:pause", { roomId: "sync-test", currentTime: 18 });
    const result = await paused;
    assert.equal(result.isPlaying, false);
    assert.equal(result.currentTime, 18);
    const requested = nextEvent<{ isPlaying: boolean; currentTime: number; url: string }>(guest, "sync:response");
    guest.emit("sync:request", { roomId: "sync-test" });
    const synchronized = await requested;
    assert.equal(synchronized.url, "https://example.com/test.mp4");
    assert.equal(synchronized.isPlaying, false);
    assert.equal(synchronized.currentTime, 18);
  } finally {
    host?.disconnect();
    guest?.disconnect();
    server.kill();
  }
});
