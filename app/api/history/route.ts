import { endpoint } from "../../../server/http";
export const GET = endpoint((book, req) => {
  const p = new URL(req.url).searchParams;
  return book.history(
    p.get("q")?.trim() ?? "",
    p.get("kind") ?? "",
    p.get("before") ?? "",
    p.get("date") ?? "",
  );
});
