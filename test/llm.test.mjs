import test from "node:test";
import assert from "node:assert/strict";
import { chatWithFallback, createClient } from "../lib/llm.js";

test("no client without a Gemini key", () => {
  assert.equal(createClient(""), null);
});

test("client points at Gemini's OpenAI-compatible endpoint", () => {
  const client = createClient("test-key");
  assert.equal(client.baseURL, "https://generativelanguage.googleapis.com/v1beta/openai/");
});

// A stand-in client that answers each model with a scripted result.
const fakeClient = (outcomes, calls = []) => ({
  chat: { completions: { create: async ({ model }) => {
    calls.push(model);
    const out = outcomes[model];
    if (out instanceof Error) throw out;
    return out;
  } } },
});
const httpError = (status) => Object.assign(new Error(`${status}`), { status });

test("falls back to the next model when one is overloaded", async () => {
  const calls = [];
  const client = fakeClient({ a: httpError(503), b: "ok" }, calls);
  assert.equal(await chatWithFallback(client, ["a", "b"], {}), "ok");
  assert.deepEqual(calls, ["a", "b"]);
});

test("does not fall back on a bad request", async () => {
  const calls = [];
  const client = fakeClient({ a: httpError(400), b: "ok" }, calls);
  await assert.rejects(chatWithFallback(client, ["a", "b"], {}), { status: 400 });
  assert.deepEqual(calls, ["a"]);
});
