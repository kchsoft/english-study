export const kinds = ["숙어", "단어", "문장"] as const;
export type Kind = (typeof kinds)[number];
export interface Example {
  english: string;
  translation: string;
  situation: string;
}
export interface ExpressionInput {
  kind: Kind;
  term: string;
  meaning: string;
  examples: Example[];
}
export interface Expression extends ExpressionInput {
  id: string;
  createdAt: string;
}
export interface ExpressionDate {
  date: string;
  count: number;
}
export interface ExpressionGroup extends ExpressionDate {
  items: Expression[];
}
export interface HistoryPage {
  groups: ExpressionGroup[];
  nextCursor: string | null;
}
export type Draft = ExpressionInput & { id?: string };
export function isKind(value: unknown): value is Kind {
  return kinds.some((kind) => kind === value);
}
