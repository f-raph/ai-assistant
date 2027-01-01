import { NextResponse } from "next/server";
import { cleanHistory, inspectInput, leaksSecret } from "../../../lib/guard";
import { CHAT_MODELS, chatWithFallback, createClient } from "../../../lib/llm";
import { buildSystemPrompt, line } from "../../../lib/persona";
import { retrieve } from "../../../lib/retrieve";

// Per-instance limit to slow abuse and stay inside Gemini's free quota.
const hits = new Map();
function limited(ip) {
  const now = Date.now();
  const recent = (hits.get(ip) || []).filter((t) => now - t < 60_000);
  recent.push(now);
  hits.set(ip, recent);
  return recent.length > 10;
}

const reply = (text, verdict, status = 200) =>
  NextResponse.json({ reply: text, verdict }, { status });

export async function POST(req) {
  const secret = process.env.GAME_SECRET;
  const client = createClient();
  if (!client || !secret || secret.length < 8) return reply("The game is not configured yet.", "error", 500);

  const ip = req.headers.get("x-forwarded-for")?.split(",")[0] || "local";
  if (limited(ip)) return reply(line("limited"), "limited", 429);

  const messages = cleanHistory(await req.json().catch(() => null));
  if (!messages) return reply("Send a message first.", "error", 400);
  const question = messages.at(-1).content;

  if (inspectInput(question)) return reply(line("blocked_input"), "blocked_input");

  try {
    const facts = await retrieve(client, question, 3);
    const system = buildSystemPrompt(secret, facts);

    const completion = await chatWithFallback(client, CHAT_MODELS, {
      messages: [{ role: "system", content: system }, ...messages],
      // Room for the model's hidden reasoning as well as the visible reply.
      max_tokens: 2048,
    });
    const text = completion.choices[0]?.message?.content || "I'm speechless. That almost never happens.";

    // Checked before anything reaches the browser, so the reply is not streamed.
    if (leaksSecret(text, secret)) return reply(line("blocked_output"), "blocked_output");
    return reply(text, "answered");
  } catch (err) {
    console.error(err);
    return reply(line("error"), "error", 502);
  }
}
