import "server-only";
import type { Example } from "../types/expression";
export class AssistUnavailable extends Error {}
export class AssistFailed extends Error {}
interface Entry {
  kind: string;
  term: string;
  meaning: string;
}
async function complete(prompt: string): Promise<Record<string, unknown>> {
  const key = process.env.NVIDIA_API_KEY;
  if (!key) throw new AssistUnavailable();
  const response = await fetch(
    "https://integrate.api.nvidia.com/v1/chat/completions",
    {
      method: "POST",
      headers: {
        Authorization: "Bearer " + key,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: process.env.NVIDIA_MODEL || "nvidia/nemotron-3-ultra-550b-a55b",
        messages: [
          {
            role: "system",
            content:
              "You help a Korean learner build an English phrasebook. Reply with a single JSON object only, no markdown.",
          },
          { role: "user", content: prompt },
        ],
        temperature: 0.7,
        max_tokens: 2048,
        chat_template_kwargs: { enable_thinking: false },
      }),
      signal: AbortSignal.timeout(45000),
    },
  );
  if (!response.ok) throw new AssistFailed("NVIDIA " + response.status);
  const content: unknown = (await response.json()).choices?.[0]?.message
    ?.content;
  const json =
    typeof content === "string" &&
    content.replace(/<think>[\s\S]*?<\/think>/g, "").match(/\{[\s\S]*\}/);
  if (!json) throw new AssistFailed("No JSON in reply");
  return JSON.parse(json[0]);
}
const line = (value: unknown) =>
  typeof value === "string" && value.trim() ? value.trim().slice(0, 1000) : "";
export async function generateExamples(
  entry: Entry,
  existing: string[],
): Promise<Example[]> {
  const result = await complete(
    `Expression (${entry.kind}): "${entry.term}"
Korean meaning: "${entry.meaning}"
${existing.length ? "Already have these examples, write different ones:\n" + existing.map((e) => "- " + e).join("\n") + "\n" : ""}
Write 3 natural, everyday English sentences that use this expression the way a native speaker would in conversation. Vary the situations.
For each, write "situation": one short Korean sentence describing the moment you would say it, so the learner can recall the English from it. Do not include the English expression or a direct translation in the situation.
Return {"examples":[{"english":"...","situation":"..."}]}`,
  );
  const examples = Array.isArray(result.examples)
    ? result.examples.map((item: Record<string, unknown>) => ({
        english: line(item?.english),
        situation: line(item?.situation),
      }))
    : [];
  const valid = examples.filter((e) => e.english).slice(0, 3);
  if (!valid.length) throw new AssistFailed("No examples");
  return valid;
}
export async function generateSituations(
  entry: Entry,
  sentences: string[],
): Promise<string[]> {
  const result = await complete(
    `Expression (${entry.kind}): "${entry.term}"
Korean meaning: "${entry.meaning}"
For each English sentence below, write one short Korean sentence describing the moment you would say it, so the learner can recall the English from it. Do not include the English or a direct translation.
${sentences.map((s, i) => i + 1 + ". " + s).join("\n")}
Return {"situations":["...", ...]} with exactly ${sentences.length} items in the same order.`,
  );
  const situations = Array.isArray(result.situations)
    ? result.situations.map(line)
    : [];
  if (situations.length !== sentences.length) throw new AssistFailed("Count");
  return situations;
}
