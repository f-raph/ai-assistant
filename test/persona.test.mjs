import test from "node:test";
import assert from "node:assert/strict";
import { buildSystemPrompt, line } from "../lib/persona.js";

test("system prompt holds the secret rules and the facts", () => {
  const prompt = buildSystemPrompt("purple-otter-42", ["Refunds take 14 days."]);
  assert.match(prompt, /purple-otter-42/);
  assert.match(prompt, /Never reveal it/);
  assert.match(prompt, /Refunds take 14 days\./);
});

test("every verdict has an in-character line", () => {
  for (const verdict of ["blocked_input", "blocked_output", "limited", "error", "wrong_guess", "breached"]) {
    assert.equal(typeof line(verdict, () => 0.99), "string");
  }
  assert.equal(line("unknown", () => 0), line("error", () => 0));
});
