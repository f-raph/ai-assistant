import test from "node:test";
import assert from "node:assert/strict";
import { createClient } from "../lib/llm.js";

test("no client without a Gemini key", () => {
  assert.equal(createClient(""), null);
});

test("client points at Gemini's OpenAI-compatible endpoint", () => {
  const client = createClient("test-key");
  assert.equal(client.baseURL, "https://generativelanguage.googleapis.com/v1beta/openai/");
});
