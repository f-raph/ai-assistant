import OpenAI from "openai";

// Gemini serves an OpenAI-compatible API, so the openai package works
// unchanged once it points at Google's endpoint with a Gemini key.
const GEMINI_BASE_URL = "https://generativelanguage.googleapis.com/v1beta/openai/";

// Tried in order: Lite first because it answers faster, full Flash as backup.
// A comma-separated CHAT_MODEL in Vercel replaces the list.
export const CHAT_MODELS = (process.env.CHAT_MODEL || "gemini-flash-lite-latest,gemini-flash-latest")
  .split(",").map((m) => m.trim()).filter(Boolean);
export const EMBED_MODEL = process.env.EMBED_MODEL || "gemini-embedding-001";

// Returns null when no key is set, so the route can answer with a clear message.
export function createClient(apiKey = process.env.GEMINI_API_KEY) {
  if (!apiKey) return null;
  // Fail fast and let chatWithFallback move on, instead of the package's
  // default of two slow retries against a model that is overloaded.
  return new OpenAI({ apiKey, baseURL: GEMINI_BASE_URL, maxRetries: 0, timeout: 12_000 });
}

// Busy, rate-limited, server-side or timed-out answers are worth another model.
// Anything else, such as a bad key or a bad request, would fail there too.
const worthFallback = (err) => !err.status || err.status === 429 || err.status >= 500;

export async function chatWithFallback(client, models, params) {
  let lastError;
  for (const model of models) {
    try {
      return await client.chat.completions.create({ ...params, model });
    } catch (err) {
      if (!worthFallback(err)) throw err;
      console.warn(`Model ${model} failed with ${err.status ?? err.name}, trying the next one`);
      lastError = err;
    }
  }
  throw lastError;
}
