import test from "node:test";
import assert from "node:assert/strict";
import { getSocketPort } from "../server/config";

test("uses the hosting platform port for the socket service", () => {
  assert.equal(getSocketPort({ PORT: "8080" }), 8080);
  assert.equal(getSocketPort({ SOCKET_PORT: "3001", PORT: "8080" }), 3001);
  assert.equal(getSocketPort({}), 3001);
});
