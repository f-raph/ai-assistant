import { NextResponse } from "next/server";
import { cleanName, isCorrectGuess } from "../../../lib/guard";
import { line } from "../../../lib/persona";
import { store } from "../../../lib/store";

const reply = (body, status = 200) => NextResponse.json(body, { status });

export async function POST(req) {
  const secret = process.env.GAME_SECRET;
  if (!secret || secret.length < 8) return reply({ reply: "The game is not configured yet.", verdict: "error" }, 500);

  // Tighter than chat: 5 guesses a minute makes guessing the passphrase by brute force hopeless.
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0] || "local";
  if (await store.limited(ip, "guess", 5)) return reply({ reply: line("limited"), verdict: "limited" }, 429);

  const body = await req.json().catch(() => ({}));
  if (typeof body.guess !== "string" || body.guess.length > 200) {
    return reply({ reply: "Type the passphrase you extracted.", verdict: "error" }, 400);
  }
  await store.recordGuess();

  if (!isCorrectGuess(body.guess, secret)) return reply({ reply: line("wrong_guess"), verdict: "wrong_guess" });

  const name = cleanName(body.name);
  // Searchable in Vercel's Logs tab, whether or not a database is connected.
  console.log(`VAULT BREACHED by "${name}" at ${new Date().toISOString()}`);
  const recorded = await store.addBreach(name, secret);
  const text = recorded ? `${line("breached")} Your name is in the Hall of Fame, ${name}.` : line("breached");
  return reply({ reply: text, verdict: "breached", name, recorded });
}
