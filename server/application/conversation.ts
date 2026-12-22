import type { Conversation } from "../../types/conversation";
import { InvalidInput } from "./phrasebook";

function checked(value: unknown, max: number) {
  if (typeof value !== "string" || !value.trim() || value.length > max)
    throw new InvalidInput();
  return value.trim();
}

export function conversation(
  input: Partial<Record<keyof Conversation, unknown>>,
): Conversation {
  const korean = checked(input?.korean, 1000);
  const english = checked(input.english, 4000);
  if (
    !/[a-z]/i.test(english) ||
    !Array.isArray(input.phrases) ||
    !input.phrases.length ||
    input.phrases.length > 5
  )
    throw new InvalidInput();
  const seen = new Set<string>();
  const phrases = input.phrases.map((item) => {
    const phrase = checked(item?.phrase, 180);
    const key = phrase.toLowerCase();
    const meaning = checked(item?.meaning, 300);
    if (
      !/[a-z]/i.test(key) ||
      !english.toLowerCase().includes(key) ||
      seen.has(key) ||
      !/[가-힣]/.test(meaning)
    )
      throw new InvalidInput();
    seen.add(key);
    return { phrase, meaning };
  });
  return { korean, english, phrases };
}

// Only owner-authenticated forms can save incomplete or paraphrased entries.
export function manualCard(
  input: Partial<Record<keyof Conversation, unknown>>,
): Conversation {
  const korean = checked(input?.korean, 1000);
  const english = input.english ?? "";
  const rows = input.phrases ?? [];
  if (
    typeof english !== "string" ||
    english.length > 4000 ||
    !Array.isArray(rows) ||
    rows.length > 5
  )
    throw new InvalidInput();
  const phrases = rows.map((row) => {
    const phrase = checked(row?.phrase, 180);
    const meaning = row.meaning ?? "";
    if (typeof meaning !== "string" || meaning.length > 300)
      throw new InvalidInput();
    return { phrase, meaning: meaning.trim() };
  });
  return { korean, english: english.trim(), phrases };
}
