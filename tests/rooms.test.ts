import test from "node:test";
import assert from "node:assert/strict";
import { RoomStore } from "../server/rooms";

const viewer = (id: string, joinedAt: number) => ({ id, name: id, joinedAt });

test("host departure promotes the oldest remaining viewer", () => {
  const store = new RoomStore();
  store.addViewer("room", viewer("host", 1));
  store.addViewer("room", viewer("later", 3));
  store.addViewer("room", viewer("older", 2));
  assert.equal(store.removeViewer("room", "host").promotedHost?.id, "older");
  assert.equal(store.isHost("room", "older"), true);
});

test("playback control follows room mode and membership", () => {
  const store = new RoomStore();
  store.addViewer("room", viewer("host", 1));
  store.addViewer("room", viewer("viewer", 2));
  assert.equal(store.canControlPlayback("room", "viewer"), false);
  store.setHostOnlyControls("room", false);
  assert.equal(store.canControlPlayback("room", "viewer"), true);
  assert.equal(store.canControlPlayback("room", "absent"), false);
});

test("late join timestamps advance at the playback rate", (context) => {
  context.mock.timers.enable({ apis: ["Date"], now: 1000 });
  const store = new RoomStore();
  const room = store.addViewer("room", viewer("host", 1));
  store.updateVideo("room", { url: "video", isPlaying: true, currentTime: 10, playbackRate: 1.5 });
  context.mock.timers.tick(4000);
  assert.equal(store.getEffectiveVideoState(room).currentTime, 16);
});

test("empty rooms expire unless a viewer rejoins", (context) => {
  context.mock.timers.enable({ apis: ["setTimeout"] });
  const store = new RoomStore();
  store.addViewer("room", viewer("host", 1));
  store.removeViewer("room", "host");
  context.mock.timers.tick(14000);
  store.addViewer("room", viewer("new", 2));
  context.mock.timers.tick(2000);
  assert.ok(store.getRoom("room"));
  store.removeViewer("room", "new");
  context.mock.timers.tick(15000);
  assert.equal(store.getRoom("room"), undefined);
});
