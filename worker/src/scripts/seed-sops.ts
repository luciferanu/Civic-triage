import { ai } from "../ai/index.js";
import { pool, toVector } from "../db.js";
import { SOPS } from "./sops.js";

// Embed everything first so a provider failure leaves the database untouched.
const prepared = [];
for (const sop of SOPS) {
  const chunks = sop.content.split("\n\n");
  const embeddings = [];
  for (const chunk of chunks) {
    embeddings.push(await ai.embed(`${sop.title}. ${chunk}`, "document"));
  }
  prepared.push({ sop, chunks, embeddings });
}

const client = await pool.connect();
try {
  await client.query("BEGIN");
  for (const { sop, chunks, embeddings } of prepared) {
    await client.query(
      `INSERT INTO sops (id, title, department, base_severity, sla_hours, content)
       VALUES ($1, $2, $3, $4, $5, $6)
       ON CONFLICT (id) DO UPDATE SET title = $2, department = $3, base_severity = $4, sla_hours = $5, content = $6`,
      [sop.id, sop.title, sop.department, sop.baseSeverity, sop.slaHours, sop.content],
    );
    await client.query("DELETE FROM sop_chunks WHERE sop_id = $1 AND embedding_model = $2", [sop.id, ai.embeddingModel]);
    for (const [i, chunk] of chunks.entries()) {
      await client.query(
        "INSERT INTO sop_chunks (sop_id, chunk_index, content, embedding, embedding_model) VALUES ($1, $2, $3, $4::vector, $5)",
        [sop.id, i, chunk, toVector(embeddings[i]!), ai.embeddingModel],
      );
    }
  }
  // The rule fallback always uses mock vectors, so keep those available with any provider.
  if (ai.label !== "mock") {
    const { mockEmbed } = await import("../ai/mock.js");
    for (const { sop, chunks } of prepared) {
      await client.query("DELETE FROM sop_chunks WHERE sop_id = $1 AND embedding_model = 'mock-hash-v1'", [sop.id]);
      for (const [i, chunk] of chunks.entries()) {
        await client.query(
          "INSERT INTO sop_chunks (sop_id, chunk_index, content, embedding, embedding_model) VALUES ($1, $2, $3, $4::vector, 'mock-hash-v1')",
          [sop.id, i, chunk, toVector(mockEmbed(`${sop.title}. ${chunk}`))],
        );
      }
    }
  }
  await client.query("COMMIT");
  console.log(`Seeded ${prepared.length} SOPs using ${ai.embeddingModel}`);
} catch (err) {
  await client.query("ROLLBACK");
  throw err;
} finally {
  client.release();
  await pool.end();
}
