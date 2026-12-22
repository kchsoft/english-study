import { endpoint } from "../../../server/http";
import { manualCard } from "../../../server/application/conversation";
import { conversations } from "../../../server/postgres/repository";

import { InvalidInput } from "../../../server/application/phrasebook";

export const GET = endpoint(async (_, request) => {
  const params = new URL(request.url).searchParams;
  if (!params.has("page")) return conversations.list();
  const cursor = params.get("after");
  if (!cursor) return conversations.page();
  const [date, id, ...extra] = cursor.split("|");
  if (
    extra.length ||
    !/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{6}Z$/.test(date) ||
    !Number.isFinite(Date.parse(date)) ||
    !id ||
    !/^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i.test(id)
  )
    throw new InvalidInput();
  return conversations.page({ date, id });
});
export const POST = endpoint(async (_, request) =>
  conversations.save(manualCard(await request.json())),
);
