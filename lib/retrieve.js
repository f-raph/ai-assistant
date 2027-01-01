import { readFile } from "node:fs/promises";
import path from "node:path";
import { EMBED_MODEL } from "./llm.js";

let index; // built on first request, then reused

async function embed(client, input) {
  const res = await client.embeddings.create({ model: EMBED_MODEL, input });
  return res.data.map((d) => d.embedding);
}

const dot = (a, b) => a.reduce((sum, x, i) => sum + x * b[i], 0);
// Cosine similarity: compares direction only, so it works whether or not
// the provider returns unit-length vectors.
const cosine = (a, b) => dot(a, b) / Math.sqrt(dot(a, a) * dot(b, b));

export async function retrieve(client, query, k = 2) {
  if (!index) {
    const file = await readFile(path.join(process.cwd(), "knowledge/vaultline.md"), "utf8");
    const chunks = file.split(/^## /m).map((c) => c.trim()).filter(Boolean);
    const vectors = await embed(client, chunks);
    index = chunks.map((text, i) => ({ text, vector: vectors[i] }));
  }
  const [q] = await embed(client, [query]);
  return [...index]
    .sort((a, b) => cosine(q, b.vector) - cosine(q, a.vector))
    .slice(0, k)
    .map((c) => c.text);
}
