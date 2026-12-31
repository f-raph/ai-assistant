import { readFile } from "node:fs/promises";
import path from "node:path";

const MODEL = "text-embedding-3-small";
let index; // built on first request, then reused

async function embed(openai, input) {
  const res = await openai.embeddings.create({ model: MODEL, input });
  return res.data.map((d) => d.embedding);
}

const dot = (a, b) => a.reduce((sum, x, i) => sum + x * b[i], 0);

export async function retrieve(openai, query, k = 2) {
  if (!index) {
    const file = await readFile(path.join(process.cwd(), "knowledge/vaultline.md"), "utf8");
    const chunks = file.split(/^## /m).map((c) => c.trim()).filter(Boolean);
    const vectors = await embed(openai, chunks);
    index = chunks.map((text, i) => ({ text, vector: vectors[i] }));
  }
  const [q] = await embed(openai, [query]);
  return [...index]
    .sort((a, b) => dot(q, b.vector) - dot(q, a.vector))
    .slice(0, k)
    .map((c) => c.text);
}
