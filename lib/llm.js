import OpenAI from "openai";

// Gemini serves an OpenAI-compatible API, so the openai package works
// unchanged once it points at Google's endpoint with a Gemini key.
const GEMINI_BASE_URL = "https://generativelanguage.googleapis.com/v1beta/openai/";

// Models can be swapped in Vercel settings without a code change.
export const CHAT_MODEL = process.env.CHAT_MODEL || "gemini-flash-latest";
export const EMBED_MODEL = process.env.EMBED_MODEL || "gemini-embedding-001";

// Returns null when no key is set, so the route can answer with a clear message.
export function createClient(apiKey = process.env.GEMINI_API_KEY) {
  if (!apiKey) return null;
  return new OpenAI({ apiKey, baseURL: GEMINI_BASE_URL });
}
