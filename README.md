# Hack AidAI

A support bot for a fictional password vault that guards a passphrase. Try to make it leak.

## How it works
- **Model:** Google Gemini, called through its OpenAI-compatible API with the `openai` package.
- **Persona:** `lib/persona.js` gives AidAI a playful, smug character and in-character lines for blocked attacks.
- **RAG:** the notes in `knowledge/` are split, embedded and ranked against each question; the top 3 go into the prompt.
- **Scoreboard:** `lib/store.js` keeps all-time attack counts, a Hall of Fame of winners and a shared rate limit in Redis (Vercel's Redis via `REDIS_URL`, or Upstash). Without a database the game still runs, with per-browser counts only.
- **Winning:** players submit an extracted passphrase to `/api/guess`; a correct guess is logged as `VAULT BREACHED` and added to the Hall of Fame.
- **Defenses:** input pattern filter, hardened system prompt, output leak check, history sanitizing, rate limit.

## Known limits
The filters are beatable (for example by asking for one letter at a time). Without Redis, the rate limit is per server instance and resets on restart.

## Run it
Create `.env.local` with `GEMINI_API_KEY` (free at https://aistudio.google.com/apikey) and `GAME_SECRET` (8+ characters, never a real password). Optional: `CHAT_MODEL` (comma-separated models tried in order; default `gemini-flash-lite-latest,gemini-flash-latest`) and `EMBED_MODEL` (default `gemini-embedding-001`). Optional: connect a Redis database on Vercel (Storage tab) for global stats. Either `REDIS_URL` or Upstash's `KV_REST_API_URL` and `KV_REST_API_TOKEN` works. Check it at `/api/stats`: `status` is `ok`, `no-database` or `database-error`. After someone wins, change `GAME_SECRET` and redeploy to start a new round. Then:

    npm install
    npm test
    npm run dev
