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
