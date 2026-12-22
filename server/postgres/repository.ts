import "server-only";
import { conversation } from "../application/conversation";
import type {
  Conversation,
  ConversationPage,
  SavedConversation,
} from "../../types/conversation";
import pg from "pg";
import type { Expression, HistoryPage } from "../../types/expression";
import type { ExpressionRepository } from "../application/phrasebook";
const cache = globalThis as typeof globalThis & { phrasebookPool?: pg.Pool };
export function pool() {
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
        COALESCE((SELECT json_agg(json_build_object('english',x.english,'translation',x.translation,'situation',x.situation) ORDER BY position)
          FROM examples x WHERE x.expression_id=e.id),'[]') AS examples
      FROM expressions e
      WHERE ($2='' OR e.kind=$2) AND
        ($3='' OR (e.created_at AT TIME ZONE 'Asia/Seoul')::date=NULLIF($3,'')::date) AND
        (strpos(lower(e.term),lower($1))>0 OR strpos(lower(e.meaning),lower($1))>0
        OR EXISTS (SELECT FROM examples x WHERE x.expression_id=e.id AND
          (strpos(lower(x.english),lower($1))>0 OR strpos(lower(x.translation),lower($1))>0 OR strpos(lower(x.situation),lower($1))>0)))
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
  async history(query, kind, before): Promise<HistoryPage> {
    const pageSize = 10;
    const days = await pool().query<{ date: string; count: number }>(
      `SELECT to_char((e.created_at AT TIME ZONE 'Asia/Seoul')::date, 'YYYY-MM-DD') AS date,
        count(*)::int AS count
       FROM expressions e
       WHERE ($2='' OR e.kind=$2)
         AND ($3='' OR e.created_at < (NULLIF($3,'')::date::timestamp AT TIME ZONE 'Asia/Seoul'))
         AND (strpos(lower(e.term),lower($1))>0 OR strpos(lower(e.meaning),lower($1))>0
           OR EXISTS (SELECT FROM examples x WHERE x.expression_id=e.id AND
             (strpos(lower(x.english),lower($1))>0 OR strpos(lower(x.translation),lower($1))>0 OR strpos(lower(x.situation),lower($1))>0)))
       GROUP BY (e.created_at AT TIME ZONE 'Asia/Seoul')::date
       ORDER BY date DESC
       LIMIT $4`,
      [query, kind, before, pageSize + 1],
    );
    const page = days.rows.slice(0, pageSize);
    if (!page.length) return { groups: [], nextCursor: null };

    const result = await pool().query<Expression>(
      `SELECT e.id,e.kind,e.term,e.meaning,
        to_char(e.created_at AT TIME ZONE 'Asia/Seoul', 'YYYY-MM-DD') AS "createdAt",
        COALESCE((SELECT json_agg(json_build_object('english',x.english,'translation',x.translation,'situation',x.situation) ORDER BY position)
          FROM examples x WHERE x.expression_id=e.id),'[]') AS examples
       FROM expressions e
       WHERE (e.created_at AT TIME ZONE 'Asia/Seoul')::date = ANY($1::date[])
         AND ($3='' OR e.kind=$3)
         AND (strpos(lower(e.term),lower($2))>0 OR strpos(lower(e.meaning),lower($2))>0
           OR EXISTS (SELECT FROM examples x WHERE x.expression_id=e.id AND
             (strpos(lower(x.english),lower($2))>0 OR strpos(lower(x.translation),lower($2))>0 OR strpos(lower(x.situation),lower($2))>0)))
       ORDER BY e.created_at DESC,e.id`,
      [page.map((day) => day.date), query, kind],
    );
    const grouped = new Map(page.map((day) => [day.date, [] as Expression[]]));
    for (const item of result.rows) grouped.get(item.createdAt)?.push(item);
    return {
      groups: page.map((day) => ({
        date: day.date,
        count: grouped.get(day.date)?.length ?? 0,
        items: grouped.get(day.date) ?? [],
      })),
      nextCursor:
        days.rows.length > pageSize ? page[page.length - 1].date : null,
    };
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
          `INSERT INTO examples(expression_id,position,english,translation,situation)
          SELECT $1,ordinality,entry->>'english',entry->>'translation',entry->>'situation'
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

export const conversations = {
  async page(after?: { date: string; id: string }): Promise<ConversationPage> {
    const limit = 20;
    // Preserve PostgreSQL microseconds across page boundaries, including ties.
    const { rows } = await pool().query<
      SavedConversation & { stamp: string; total?: number }
    >(
      `SELECT id, korean, english, phrases,
        to_char(created_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS stamp
        ${after ? "" : ", (SELECT count(*)::int FROM public.conversation_cards) AS total"}
       FROM public.conversation_cards
       ${after ? "WHERE created_at < $2 OR (created_at = $2 AND id > $3)" : ""}
       ORDER BY created_at DESC, id ASC LIMIT $1`,
      after ? [limit + 1, after.date, after.id] : [limit + 1],
    );
    const last = rows[limit - 1];
    return {
      items: rows
        .slice(0, limit)
        .map(({ id, korean, english, phrases }) => ({
          id,
          korean,
          english,
          phrases,
        })),
      next: rows.length > limit ? last.stamp + "|" + last.id : null,
      total: after ? undefined : (rows[0]?.total ?? 0),
    };
  },
  async list() {
    return (
      await pool().query<SavedConversation>(
        "SELECT id, korean, english, phrases FROM public.conversation_cards ORDER BY created_at DESC, id",
      )
    ).rows;
  },
  async save(card: Conversation) {
    return (
      await pool().query<SavedConversation>(
        "INSERT INTO public.conversation_cards (korean, english, phrases) VALUES ($1,$2,$3) RETURNING id, korean, english, phrases",
        [card.korean, card.english, JSON.stringify(card.phrases)],
      )
    ).rows[0];
  },
  async update(id: string, card: Conversation) {
    return (
      await pool().query<SavedConversation>(
        "UPDATE public.conversation_cards SET korean=$2, english=$3, phrases=$4 WHERE id=$1 RETURNING id, korean, english, phrases",
        [id, card.korean, card.english, JSON.stringify(card.phrases)],
      )
    ).rows[0];
  },
  async remove(id: string) {
    return (
      await pool().query(
        "DELETE FROM public.conversation_cards WHERE id=$1 RETURNING id",
        [id],
      )
    ).rows[0];
  },
};

// The HTTP caller can only redeem the exact card authorized by the account owner.
export async function redeemCard(ticket: string) {
  const client = await pool().connect();
  try {
    await client.query("BEGIN");
    const { rows } = await client.query(
      "DELETE FROM phrasebook_private.card_tickets WHERE digest=sha256(convert_to($1::text,'UTF8')) AND expires_at > clock_timestamp() RETURNING payload",
      [ticket],
    );
    if (!rows.length) {
      await client.query("ROLLBACK");
      return null;
    }
    const card = conversation(rows[0].payload);
    const result = await client.query<{ id: string }>(
      "INSERT INTO public.conversation_cards (korean,english,phrases) VALUES ($1,$2,$3) RETURNING id",
      [card.korean, card.english, JSON.stringify(card.phrases)],
    );
    await client.query("COMMIT");
    return result.rows[0];
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}
