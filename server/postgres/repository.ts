import "server-only";
import pg from "pg";
import type { Expression } from "../../types/expression";
import type { ExpressionRepository } from "../application/phrasebook";
const cache = globalThis as typeof globalThis & { phrasebookPool?: pg.Pool };
function pool() {
  if (!process.env.DATABASE_URL) throw Error("Missing DATABASE_URL");
  return (cache.phrasebookPool ??= new pg.Pool({
    connectionString: process.env.DATABASE_URL,
    max: 3,
    connectionTimeoutMillis: 8000,
    idleTimeoutMillis: 20000,
  }));
}
export const repository: ExpressionRepository = {
  async list(query, kind, date, order) {
    const result = await pool().query<Expression>(
      `
      SELECT e.id,e.kind,e.term,e.meaning,
        to_char(e.created_at AT TIME ZONE 'Asia/Seoul', 'YYYY-MM-DD') AS "createdAt",
        COALESCE((SELECT json_agg(json_build_object('english',x.english,'situation',x.situation) ORDER BY position)
          FROM examples x WHERE x.expression_id=e.id),'[]') AS examples
      FROM expressions e
      WHERE ($2='' OR e.kind=$2) AND
        ($3='' OR (e.created_at AT TIME ZONE 'Asia/Seoul')::date=NULLIF($3,'')::date) AND
        (strpos(lower(e.term),lower($1))>0 OR strpos(lower(e.meaning),lower($1))>0
        OR EXISTS (SELECT FROM examples x WHERE x.expression_id=e.id AND
          (strpos(lower(x.english),lower($1))>0 OR strpos(lower(x.situation),lower($1))>0)))
      ORDER BY
        CASE WHEN $4='created' THEN e.created_at END DESC,
        e.updated_at DESC,e.id`,
      [query, kind, date, order],
    );
    return result.rows;
  },
  async dates() {
    const result = await pool().query<{ date: string; count: number }>(
      `SELECT to_char((created_at AT TIME ZONE 'Asia/Seoul')::date, 'YYYY-MM-DD') AS date,
        count(*)::int AS count
       FROM expressions
       GROUP BY (created_at AT TIME ZONE 'Asia/Seoul')::date
       ORDER BY date DESC`,
    );
    return result.rows;
  },
  async save(id, { kind, term, meaning, examples }) {
    const client = await pool().connect();
    try {
      await client.query("BEGIN");
      const args = [kind, term, meaning];
      const result = id
        ? await client.query<{ id: string }>(
            "UPDATE expressions SET kind=$1,term=$2,meaning=$3,updated_at=now() WHERE id=$4 RETURNING id",
            [...args, id],
          )
        : await client.query<{ id: string }>(
            "INSERT INTO expressions(kind,term,meaning) VALUES ($1,$2,$3) RETURNING id",
            args,
          );
      if (result.rowCount) {
        id = result.rows[0].id;
        await client.query("DELETE FROM examples WHERE expression_id=$1", [id]);
        await client.query(
          `INSERT INTO examples(expression_id,position,english,situation)
          SELECT $1,ordinality,entry->>'english',entry->>'situation'
          FROM jsonb_array_elements($2::jsonb) WITH ORDINALITY AS x(entry,ordinality)`,
          [id, JSON.stringify(examples)],
        );
      }
      await client.query("COMMIT");
      return result.rows[0] ?? null;
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    } finally {
      client.release();
    }
  },
  async remove(id) {
    return (
      await pool().query<{ id: string }>(
        "DELETE FROM expressions WHERE id=$1 RETURNING id",
        [id],
      )
    ).rows[0];
  },
};
