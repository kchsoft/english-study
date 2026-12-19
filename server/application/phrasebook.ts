import {
  isKind,
  type Expression,
  type ExpressionInput,
  type ExpressionDate,
  type HistoryPage,
} from "../../types/expression";
export interface ExpressionRepository {
  list(
    query: string,
    kind: string,
    date: string,
    order: string,
  ): Promise<Expression[]>;
  dates(): Promise<ExpressionDate[]>;
  history(query: string, kind: string, before: string): Promise<HistoryPage>;
  save(
    id: string | null,
    value: ExpressionInput,
  ): Promise<{ id: string } | null>;
  remove(id: string): Promise<{ id: string } | undefined>;
}
export class InvalidInput extends Error {}
function record(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== "object") throw new InvalidInput();
  return value as Record<string, unknown>;
}
function text(value: unknown, required = true) {
  if (
    typeof value !== "string" ||
    (required && !value.trim()) ||
    value.length > 10000
  )
    throw new InvalidInput();
  return value.trim();
}
function validDate(date: string) {
  if (!date) return;
  const parsed = new Date(date + "T00:00:00Z");
  if (
    !/^\d{4}-\d{2}-\d{2}$/.test(date) ||
    Number.isNaN(parsed.getTime()) ||
    parsed.toISOString().slice(0, 10) !== date
  )
    throw new InvalidInput();
}
function validate(value: unknown): ExpressionInput {
  const entry = record(value);
  if (!isKind(entry.kind) || !Array.isArray(entry.examples))
    throw new InvalidInput();
  return {
    kind: entry.kind,
    term: text(entry.term),
    meaning: text(entry.meaning),
    examples: entry.examples.map((item: unknown) => {
      const example = record(item);
      return {
        english: text(example.english),
        translation: text(example.translation ?? "", false),
        situation: text(example.situation, false),
      };
    }),
  };
}
export function phrasebook(repository: ExpressionRepository) {
  return {
    list: (query: string, kind: string, date: string, order: string) => {
      validDate(date);
      if (order !== "" && order !== "created") throw new InvalidInput();
      return repository.list(query, kind, date, order);
    },
    dates: () => repository.dates(),
    history: async (
      query: string,
      kind: string,
      before: string,
      date: string,
    ) => {
      validDate(before);
      validDate(date);
      if (date) {
        const items = await repository.list(query, kind, date, "created");
        return {
          groups: items.length ? [{ date, count: items.length, items }] : [],
          nextCursor: null,
        };
      }
      return repository.history(query, kind, before);
    },
    save: (id: string | null, value: unknown) =>
      repository.save(id, validate(value)),
    remove: (id: string) => repository.remove(id),
  };
}
