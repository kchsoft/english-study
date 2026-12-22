import { readFile } from "node:fs/promises";
import pg from "pg";
if (!process.env.DATABASE_URL) throw Error("DATABASE_URL을 설정하세요.");
const client = new pg.Client({ connectionString: process.env.DATABASE_URL });
await client.connect();
try {
  await client.query("BEGIN");
  await client.query("SELECT pg_advisory_xact_lock(2041201)");
  await client.query(
    "CREATE TABLE IF NOT EXISTS phrasebook_migrations (name text PRIMARY KEY)",
  );
  for (const name of [
    "001_phrasebook.sql",
    "002_created_at.sql",
    "003_example_translation.sql",
    "004_conversations.sql",
    "005_chatgpt.sql",
    "006_conversation_drafts.sql",
    "007_mcp.sql",
  ]) {
    const applied = await client.query(
      "SELECT 1 FROM phrasebook_migrations WHERE name=$1",
      [name],
    );
    if (!applied.rowCount) {
      await client.query(
        await readFile(new URL("../db/" + name, import.meta.url), "utf8"),
      );
      await client.query("INSERT INTO phrasebook_migrations VALUES ($1)", [
        name,
      ]);
    }
  }
  await client.query("COMMIT");
} catch (error) {
  await client.query("ROLLBACK");
  throw error;
} finally {
  await client.end();
}
