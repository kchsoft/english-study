import {
  isKind,
  type Expression,
  type ExpressionInput,
} from "../../types/expression";
export interface ExpressionRepository {
  list(query: string, kind: string): Promise<Expression[]>;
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
        situation: text(example.situation, false),
      };
    }),
  };
}
export function phrasebook(repository: ExpressionRepository) {
  return {
    list: (query: string, kind: string) => repository.list(query, kind),
    save: (id: string | null, value: unknown) =>
      repository.save(id, validate(value)),
    remove: (id: string) => repository.remove(id),
  };
}
