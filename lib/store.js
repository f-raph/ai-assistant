import { createHash } from "node:crypto";
import { Redis } from "@upstash/redis";
import { createClient } from "redis";

// Vercel's Upstash integration sets KV_REST_API_URL and KV_REST_API_TOKEN, sometimes
// behind a prefix chosen at setup (STORAGE_KV_REST_API_URL...). Upstash's own docs
// use UPSTASH_REDIS_REST_URL and _TOKEN. Any of these works, and so does REDIS_URL (below).
export function findCredentials(env = process.env) {
  const pick = (suffix) => {
    const name = Object.keys(env).sort().find((k) => k.endsWith(suffix) && env[k]);
    return name && env[name];
  };
  const url = pick("UPSTASH_REDIS_REST_URL") || pick("KV_REST_API_URL");
  // Never the read-only token: the game writes counts.
  const token = pick("UPSTASH_REDIS_REST_TOKEN") || pick("KV_REST_API_TOKEN");
  return url && token ? { url, token } : null;
}

// Vercel's own Redis database gives a standard REDIS_URL instead. This adapter
// offers the same few commands the store uses, over the standard redis package.
export function tcpClient(url) {
  let ready; // one shared connection, opened on first use
  const conn = () => {
    if (!ready) {
      const client = createClient({ url, socket: { connectTimeout: 5000, reconnectStrategy: false } });
      // Without a listener, a dropped connection would crash the server.
      client.on("error", (err) => console.error("redis:", err.message));
      ready = client.connect().catch((err) => {
        ready = null; // try again on the next request
        throw err;
      });
    }
    return ready;
  };
  return {
    incr: async (k) => (await conn()).incr(k),
    expire: async (k, s) => (await conn()).expire(k, s),
    hincrby: async (k, f, n) => (await conn()).hIncrBy(k, f, n),
    hgetall: async (k) => (await conn()).hGetAll(k),
    set: async (k, v, { nx } = {}) => (await conn()).set(k, String(v), nx ? { NX: true } : undefined),
    lpush: async (k, v) => (await conn()).lPush(k, v),
    ltrim: async (k, a, b) => (await conn()).lTrim(k, a, b),
    lrange: async (k, a, b) => (await conn()).lRange(k, a, b),
    // For tests and scripts: close the connection so the process can exit.
    quit: async () => ready && (await conn()).quit(),
  };
}

function defaultClient() {
  const creds = findCredentials();
  if (creds) return new Redis(creds);
  return process.env.REDIS_URL ? tcpClient(process.env.REDIS_URL) : null;
}

const STATS = "aidai:stats"; // hash: attempts, blocked_input, blocked_output, guesses, breaches
const HALL = "aidai:hall"; // list of breaches, newest first
const COUNTED = ["answered", "blocked_input", "blocked_output"];
const hash = (s) => createHash("sha256").update(s).digest("hex").slice(0, 16);

// db = a Redis client, or null when no database is connected. Tests pass a fake.
export function createStore(db = defaultClient()) {
  const memory = new Map(); // rate-limit fallback when there is no database

  // Storage must never break the game: log the problem and carry on.
  const safe = async (fn, fallback) => {
    if (!db) return fallback;
    try {
      return await fn();
    } catch (err) {
      console.error("store:", err.message);
      return fallback;
    }
  };

  return {
    enabled: Boolean(db),

    // True when this IP went over `max` requests in the current minute.
    // With Redis the count is shared by every server instance and survives restarts.
    async limited(ip, bucket, max) {
      const minute = Math.floor(Date.now() / 60_000);
      const key = `aidai:rate:${bucket}:${ip}:${minute}`;
      const count = await safe(async () => {
        const n = await db.incr(key);
        if (n === 1) await db.expire(key, 60);
        return n;
      }, null);
      if (count !== null) return count > max;
      // No database: count in this instance's memory, dropping old minutes.
      for (const k of memory.keys()) if (!k.endsWith(`:${minute}`)) memory.delete(k);
      memory.set(key, (memory.get(key) || 0) + 1);
      return memory.get(key) > max;
    },

    // Counts every chat message that reached the defenses, and which layer caught it.
    async recordVerdict(verdict) {
      if (!COUNTED.includes(verdict)) return;
      await safe(async () => {
        await db.hincrby(STATS, "attempts", 1);
        if (verdict !== "answered") await db.hincrby(STATS, verdict, 1);
      });
    },

    async recordGuess() {
      await safe(() => db.hincrby(STATS, "guesses", 1));
    },

    // Adds a winner to the Hall of Fame once per name per passphrase.
    // Only a hash of the passphrase is stored, never the passphrase itself.
    async addBreach(name, secret) {
      return safe(async () => {
        const first = await db.set(`aidai:seen:${hash(secret)}:${name.toLowerCase()}`, 1, { nx: true });
        if (!first) return false;
        await db.lpush(HALL, JSON.stringify({ name, at: new Date().toISOString() }));
        await db.ltrim(HALL, 0, 49);
        await db.hincrby(STATS, "breaches", 1);
        return true;
      }, false);
    },

    // status: "ok", "no-database" (no settings found) or "database-error" (see the logs).
    async summary() {
      if (!db) return { enabled: false, status: "no-database", stats: null, hall: [] };
      return safe(async () => {
        const raw = (await db.hgetall(STATS)) || {};
        const stats = Object.fromEntries(
          ["attempts", "blocked_input", "blocked_output", "guesses", "breaches"].map((k) => [k, Number(raw[k] || 0)])
        );
        // The client may hand back list items already parsed from JSON.
        const hall = ((await db.lrange(HALL, 0, 9)) || []).map((e) => (typeof e === "string" ? JSON.parse(e) : e));
        return { enabled: true, status: "ok", stats, hall };
      }, { enabled: false, status: "database-error", stats: null, hall: [] });
    },
  };
}

export const store = createStore();
