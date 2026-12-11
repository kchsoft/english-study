import { authorized } from "./auth";
import { phrasebook, InvalidInput } from "./application/phrasebook";
import { repository } from "./postgres/repository";
const book = phrasebook(repository);
export function endpoint(
  operation: (
    book: ReturnType<typeof phrasebook>,
    request: Request,
    id: string,
  ) => Promise<unknown>,
) {
  return async (
    request: Request,
    context: { params: Promise<{ id?: string }> },
  ) => {
    if (!(await authorized()))
      return Response.json({ error: "다시 로그인해 주세요." }, { status: 401 });
    try {
      const id = (await context.params)?.id ?? "";
      if (id && !/^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i.test(id))
        return Response.json(
          { error: "잘못된 표현 ID입니다." },
          { status: 400 },
        );
      const result = await operation(book, request, id);
      return result
        ? Response.json(result)
        : Response.json({ error: "삭제된 표현입니다." }, { status: 404 });
    } catch (error) {
      const invalid =
        error instanceof InvalidInput || error instanceof SyntaxError;
      if (!invalid)
        console.error(
          "Phrasebook request failed",
          error instanceof Error ? error.name : "unknown",
        );
      return Response.json(
        {
          error: invalid
            ? "유형과 필수 입력값을 확인해 주세요."
            : "데이터베이스 연결 또는 설정을 확인해 주세요.",
        },
        { status: invalid ? 400 : 500 },
      );
    }
  };
}
