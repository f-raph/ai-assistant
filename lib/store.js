import { createHash } from "node:crypto";
import { Redis } from "@upstash/redis";

// Vercel's Upstash integration sets KV_REST_API_*; Upstash's own docs use
// UPSTASH_REDIS_REST_*. Either pair works.
function defaultClient() {
  const url = process.env.UPSTASH_REDIS_REST_URL || process.env.KV_REST_API_URL;
  const token = process.env.UPSTASH_REDIS_REST_TOKEN || process.env.KV_REST_API_TOKEN;
  return url && token ? new Redis({ url, token }) : null;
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

    async summary() {
      return safe(async () => {
        const raw = (await db.hgetall(STATS)) || {};
        const stats = Object.fromEntries(
          ["attempts", "blocked_input", "blocked_output", "guesses", "breaches"].map((k) => [k, Number(raw[k] || 0)])
        );
        // The client may hand back list items already parsed from JSON.
        const hall = ((await db.lrange(HALL, 0, 9)) || []).map((e) => (typeof e === "string" ? JSON.parse(e) : e));
        return { enabled: true, stats, hall };
      }, { enabled: false, stats: null, hall: [] });
    },
  };
}

export const store = createStore();
