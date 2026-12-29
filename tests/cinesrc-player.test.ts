import test from "node:test";
import assert from "node:assert/strict";
import { getCineSrcEmbedUrl, readCineSrcEvent, makeCineSrcCommand, getCineSrcCorrections } from "../src/lib/cinesrc-player";

test("recognizes only the supported CineSrc embed and disables automatic navigation", () => {
  const url = getCineSrcEmbedUrl("https://cinesrc.st/embed/movie/969681");
  assert.ok(url);
  assert.equal(new URL(url).searchParams.get("autoplay"), "false");
  assert.equal(new URL(url).searchParams.get("autonext"), "false");
  assert.equal(getCineSrcEmbedUrl("https://example.com/embed/movie/969681"), null);
});

test("corrects drift and play state using the room clock", () => {
  const room = { currentTime: 10, isPlaying: true, playbackRate: 1, updatedAt: 1000 };
  const player = { currentTime: 3, isPlaying: false, playbackRate: 1, updatedAt: 1000 };
  assert.deepEqual(getCineSrcCorrections(room, player, 5000), [
    makeCineSrcCommand("seek", [14]), makeCineSrcCommand("play"),
  ]);
  assert.deepEqual(getCineSrcCorrections(room, { ...room }, 5000), []);
});

test("reads documented player events and builds commands", () => {
  assert.deepEqual(readCineSrcEvent({ type: "cinesrc:timeupdate", currentTime: 42 }), {
    type: "cinesrc:timeupdate", currentTime: 42,
  });
  assert.equal(readCineSrcEvent({ type: "other" }), null);
  assert.deepEqual(makeCineSrcCommand("seek", [42]), {
    type: "cinesrc:command", command: "seek", args: [42],
  });
});
