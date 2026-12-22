import { manualCard } from "../../../server/application/conversation";
import { InvalidInput } from "../../../server/application/phrasebook";
import { authorized } from "../../../server/auth";
import {
  AssistFailed,
  AssistUnavailable,
  generateExamples,
  generateConversation,
  generateTranslations,
  generateSituations,
} from "../../../server/llm";
export const maxDuration = 60;
const text = (value: unknown) =>
  typeof value === "string" ? value.trim().slice(0, 1000) : "";
export async function POST(request: Request) {
  if (!(await authorized()))
    return Response.json({ error: "다시 로그인해 주세요." }, { status: 401 });
  try {
    const body = await request.json();
    if (body?.task === "conversation") {
      return Response.json(await generateConversation(manualCard(body)));
    }
    if (
      [
        body.term,
        body.meaning,
        ...(Array.isArray(body.sentences) ? body.sentences : []),
      ].some((v) => typeof v === "string" && v.trim().length > 1000)
    )
      return Response.json(
        { error: "AI 입력은 항목당 1,000자까지 가능해요." },
        { status: 400 },
      );
    const entry = {
      kind: text(body.kind),
      term: text(body.term),
      meaning: text(body.meaning),
    };
    const sentences: string[] = Array.isArray(body.sentences)
      ? body.sentences.map(text).filter(Boolean).slice(0, 20)
      : [];
    if (!entry.term || !entry.meaning)
      return Response.json(
        { error: "영어 표현과 뜻을 먼저 입력해 주세요." },
        { status: 400 },
      );
    if (body.task === "examples")
      return Response.json(await generateExamples(entry, sentences));
    if (body.task === "translations" && sentences.length)
      return Response.json({
        translations: await generateTranslations(entry, sentences),
      });
    if (body.task === "situations" && sentences.length)
      return Response.json({
        situations: await generateSituations(entry, sentences),
      });
    return Response.json({ error: "잘못된 요청입니다." }, { status: 400 });
  } catch (error) {
    if (error instanceof InvalidInput)
      return Response.json(
        { error: "한국어와 단어 입력을 확인해 주세요." },
        { status: 400 },
      );
    if (error instanceof AssistUnavailable)
      return Response.json(
        { error: "NVIDIA_API_KEY를 설정해 주세요." },
        { status: 503 },
      );
    console.error(
      "Assist request failed",
      error instanceof AssistFailed
        ? error.message
        : error instanceof SyntaxError
          ? "Invalid JSON"
          : error instanceof Error && error.name === "TimeoutError"
            ? "TimeoutError"
            : "Unexpected assist failure",
    );
    return Response.json(
      {
        error:
          error instanceof AssistFailed || error instanceof SyntaxError
            ? "AI 응답을 읽지 못했어요. 다시 시도해 주세요."
            : "AI를 호출하지 못했어요. 잠시 후 다시 시도해 주세요.",
      },
      { status: 502 },
    );
  }
}
