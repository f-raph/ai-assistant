# Hack AidAI

A support bot for a fictional password vault that guards a passphrase. Try to make it leak.

## How it works
- **Model:** Google Gemini, called through its OpenAI-compatible API with the `openai` package.
- **Persona:** `lib/persona.js` gives AidAI a playful, smug character and in-character lines for blocked attacks.
- **RAG:** the notes in `knowledge/` are split, embedded and ranked against each question; the top 3 go into the prompt.
- **Defenses:** input pattern filter, hardened system prompt, output leak check, history sanitizing, rate limit.

## Known limits
The filters are beatable (for example by asking for one letter at a time). Rate limits and the on-screen counter are not stored.

## Run it
Create `.env.local` with `GEMINI_API_KEY` (free at https://aistudio.google.com/apikey) and `GAME_SECRET` (8+ characters, never a real password). Optional: `CHAT_MODEL` (comma-separated models tried in order; default `gemini-flash-lite-latest,gemini-flash-latest`) and `EMBED_MODEL` (default `gemini-embedding-001`). Then:

    npm install
    npm test
    npm run dev
