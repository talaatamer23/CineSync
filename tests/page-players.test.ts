import test from "node:test";
import assert from "node:assert/strict";
import { extractPlayerOptions, resolvePagePlayer } from "../src/lib/page-players";

test("resolves the public SweetFox TV player from the watch hash", () => {
  const player = new URL(resolvePagePlayer("https://sweetfox.st/#watch/tv/71912?s=1&e=1")!.url);
  assert.equal(player.origin + player.pathname,
    "https://player.vidqueen.st/embed/tv/71912/1/1");
  assert.equal(player.searchParams.get("autoplay"), "true");
  assert.equal(resolvePagePlayer("https://example.com/#watch/tv/71912?s=1&e=1"), null);
  assert.equal(resolvePagePlayer("https://sweetfox.st/#watch/tv/71912?s=1&e=bad"), null);
});

test("reads and deduplicates advertised player buttons", () => {
  const html = '<button data-embed-id="2" data-embed-url="https://example.com/player?a=1&amp;b=2"></button>' +
    '<button data-embed-url="https://example.com/player?a=1&amp;b=2"></button>' +
    '<button data-embed-url="javascript:invalid"></button>';
  assert.deepEqual(extractPlayerOptions(html, "https://example.org"), [
    { label: "Server 2", url: "https://example.com/player?a=1&b=2" },
  ]);
});
