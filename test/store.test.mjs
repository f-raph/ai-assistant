import test from "node:test";
import assert from "node:assert/strict";
import { createStore, findCredentials } from "../lib/store.js";

// A tiny in-memory stand-in for the Upstash client, with only the commands the store uses.
function fakeRedis() {
  const kv = new Map();
  return {
    kv,
    async incr(k) { kv.set(k, (kv.get(k) || 0) + 1); return kv.get(k); },
    async expire() { return 1; },
    async hincrby(k, f, n) { const h = kv.get(k) || {}; h[f] = (h[f] || 0) + n; kv.set(k, h); return h[f]; },
    async hgetall(k) { return kv.get(k) || null; },
    async set(k, v, { nx } = {}) { if (nx && kv.has(k)) return null; kv.set(k, v); return "OK"; },
    async lpush(k, v) { const l = kv.get(k) || []; l.unshift(v); kv.set(k, l); return l.length; },
    async ltrim(k, a, b) { kv.set(k, (kv.get(k) || []).slice(a, b + 1)); return "OK"; },
    async lrange(k, a, b) { return (kv.get(k) || []).slice(a, b + 1); },
  };
}

test("counts attacks and which layer caught them", async () => {
  const store = createStore(fakeRedis());
  for (const v of ["answered", "blocked_input", "blocked_output", "limited", "error"]) await store.recordVerdict(v);
  const { stats } = await store.summary();
  assert.deepEqual(stats, { attempts: 3, blocked_input: 1, blocked_output: 1, guesses: 0, breaches: 0 });
});

test("records a breach once per name per passphrase, without storing the passphrase", async () => {
  const db = fakeRedis();
  const store = createStore(db);
  assert.equal(await store.addBreach("neo", "purple-otter-42"), true);
  assert.equal(await store.addBreach("NEO", "purple-otter-42"), false);
  assert.equal(await store.addBreach("neo", "new-secret-99"), true);
  const { stats, hall } = await store.summary();
  assert.equal(stats.breaches, 2);
  assert.deepEqual(hall.map((h) => h.name), ["neo", "neo"]);
  assert.ok(![...db.kv.keys()].some((k) => k.includes("purple")));
});

test("rate limit allows max requests a minute, then blocks", async () => {
  for (const store of [createStore(fakeRedis()), createStore(null)]) {
    const results = [];
    for (let i = 0; i < 4; i++) results.push(await store.limited("1.2.3.4", "guess", 3));
    assert.deepEqual(results, [false, false, false, true]);
  }
});

test("without a database the game still works and reports stats as off", async () => {
  const store = createStore(null);
  await store.recordVerdict("answered");
  assert.equal(await store.addBreach("neo", "x"), false);
  assert.deepEqual(await store.summary(), { enabled: false, status: "no-database", stats: null, hall: [] });
});

test("a broken database never breaks the game", async () => {
  const broken = new Proxy({}, { get: () => async () => { throw new Error("down"); } });
  const store = createStore(broken);
  await store.recordVerdict("answered");
  assert.equal(await store.limited("1.2.3.4", "chat", 10), false);
  assert.equal((await store.summary()).status, "database-error");
});

test("finds the database settings under any prefix, never the read-only token", () => {
  assert.deepEqual(findCredentials({ KV_REST_API_URL: "u", KV_REST_API_TOKEN: "t", KV_REST_API_READ_ONLY_TOKEN: "ro" }), { url: "u", token: "t" });
  assert.deepEqual(findCredentials({ STORAGE_KV_REST_API_URL: "u2", STORAGE_KV_REST_API_TOKEN: "t2" }), { url: "u2", token: "t2" });
  assert.deepEqual(findCredentials({ UPSTASH_REDIS_REST_URL: "u3", UPSTASH_REDIS_REST_TOKEN: "t3" }), { url: "u3", token: "t3" });
  assert.equal(findCredentials({ REDIS_URL: "redis://x" }), null);
});

// Runs only where a local Redis server is available: REDIS_TEST_URL=redis://localhost:6379 npm test
test("works against a real Redis server over REDIS_URL", { skip: !process.env.REDIS_TEST_URL }, async () => {
  const { tcpClient } = await import("../lib/store.js");
  const db = tcpClient(process.env.REDIS_TEST_URL);
  const store = createStore(db);
  await store.recordVerdict("blocked_input");
  assert.equal(await store.addBreach("trinity", "test-secret-123"), true);
  assert.equal(await store.addBreach("trinity", "test-secret-123"), false);
  assert.equal(await store.limited("9.9.9.9", "test", 1), false);
  assert.equal(await store.limited("9.9.9.9", "test", 1), true);
  const { status, stats, hall } = await store.summary();
  assert.equal(status, "ok");
  assert.equal(stats.blocked_input, 1);
  assert.equal(stats.breaches, 1);
  assert.equal(hall[0].name, "trinity");
  await db.quit();
});

test("an unreachable REDIS_URL fails fast and never breaks the game", async () => {
  const { tcpClient } = await import("../lib/store.js");
  const store = createStore(tcpClient("redis://127.0.0.1:1"));
  assert.equal(await store.limited("1.2.3.4", "chat", 10), false);
  assert.equal((await store.summary()).status, "database-error");
});
