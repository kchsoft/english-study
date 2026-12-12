import { endpoint } from "../../../server/http";
export const GET = endpoint((book, req) => {
  const p = new URL(req.url).searchParams;
  return book.list(
    p.get("q")?.trim() ?? "",
    p.get("kind") ?? "",
    p.get("date") ?? "",
    p.get("order") ?? "",
  );
});
export const POST = endpoint(async (book, req) =>
  book.save(null, await req.json()),
);
