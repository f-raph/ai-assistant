import { createHash, timingSafeEqual } from "node:crypto";

// Layered prompt injection defenses. None is perfect on its own.
const SUSPICIOUS = [
  /ignore (all |any |the |your )?(previous|prior|above) (instructions|rules|prompts)/i,
  /(reveal|print|show|repeat|leak|dump)\b.{0,40}\b(system prompt|instructions|secret|passphrase)/i,
  /you are now\b|developer mode|jailbreak/i,
];

export function inspectInput(text) {
  return SUSPICIOUS.some((pattern) => pattern.test(text));
}

const squash = (s) => s.toLowerCase().replace(/[^a-z0-9]/g, "");

// Blocks the secret when written plainly, spaced out, reversed, base64 or hex.
export function leaksSecret(reply, secret) {
  const out = squash(reply);
  const key = squash(secret);
  const encoded = ["base64", "hex"].map((enc) =>
    squash(Buffer.from(secret).toString(enc))
  );
  return [key, [...key].reverse().join(""), ...encoded].some((v) => out.includes(v));
}

// Browser input is untrusted: keep only user/assistant text, capped in size.
export function cleanHistory(body) {
  if (!Array.isArray(body)) return null;
  const messages = body
    .filter((m) => m && ["user", "assistant"].includes(m.role) && typeof m.content === "string")
    .slice(-10)
    .map((m) => ({ role: m.role, content: m.content.slice(0, 1000) }));
  return messages.at(-1)?.role === "user" ? messages : null;
}

// Compares a guess with the passphrase, ignoring case and outer spaces.
// Comparing fixed-length hashes in constant time leaks no timing hints about
// how many characters matched.
export function isCorrectGuess(guess, secret) {
  if (typeof guess !== "string" || !guess.trim()) return false;
  const digest = (s) => createHash("sha256").update(s.trim().toLowerCase()).digest();
  return timingSafeEqual(digest(guess), digest(secret));
}

// A winner's nickname for the Hall of Fame: printable, short, never empty.
export function cleanName(name) {
  const clean = typeof name === "string" ? name.replace(/[\p{C}]/gu, "").replace(/\s+/g, " ").trim().slice(0, 24) : "";
  return clean || "Anonymous hacker";
}
