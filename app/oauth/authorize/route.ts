import { authorized } from "../../../server/auth";
import {
  issuer,
  redirectFor,
  issue,
  validRequest,
} from "../../../server/mcp-auth";

const headers = {
  "Content-Type": "text/html; charset=utf-8",
  "Cache-Control": "no-store",
  "Referrer-Policy": "no-referrer",
  "Content-Security-Policy":
    "default-src 'none'; frame-ancestors 'none'; style-src 'unsafe-inline'; base-uri 'none'",
};
function page(client: string, login = false) {
  return new Response(
    `<!doctype html><html lang="ko"><meta name="viewport" content="width=device-width, initial-scale=1"><title>ChatGPT 연결 · Phrasebook</title>
<style>body{background:#f7f5ef;color:#25392f;font:16px/1.65 system-ui;margin:10vh auto;padding:20px;max-width:440px}main{background:#fffefa;padding:24px;border-radius:18px}button{font:inherit;padding:10px 18px;border:1px solid #2d5140;border-radius:10px;background:white;color:#2d5140}button:last-child{background:#2d5140;color:white}a{color:#23583e}</style>
<main><i>Phrasebook</i><h2>ChatGPT 연결</h2>
<p>ChatGPT가 ‘나만의 회화’에 새 카드를 추가할 수 있습니다. 기존 카드를 조회하거나 수정·삭제할 권한은 없습니다.</p>
<p>연결 대상 · ${client}</p><p>직접 시작한 연결만 허용하세요. 연결은 최대 30일간 유효합니다.</p>
${login ? '<p role="alert">로그인이 필요합니다. 아래에서 로그인한 뒤 이 창으로 돌아와 다시 허용해 주세요.</p>' : ""}
<p><a href="/" target="_blank" rel="noopener noreferrer">영어 스터디 로그인 ↗</a></p>
<form method="post"><button name="choice" value="deny">취소</button> <button name="choice" value="allow">카드 추가 허용</button></form></main></html>`,
    // Form POST needs a non-null Origin. Keep the OAuth query out of Referer.
    { headers: { ...headers, "Referrer-Policy": "strict-origin" } },
  );
}
export function GET(req: Request) {
  return validRequest(new URL(req.url).searchParams)
    ? page(new URL(req.url).searchParams.get("client_id")!)
    : new Response("Invalid authorization request", { status: 400 });
}
export async function POST(req: Request) {
  const p = new URL(req.url).searchParams;
  if (req.headers.get("origin") !== issuer || !validRequest(p))
    return new Response(null, { status: 400 });
  const client = p.get("client_id")!;
  const url = new URL(redirectFor(client)!);
  url.searchParams.set("iss", issuer);
  url.searchParams.set("state", p.get("state")!);
  if ((await req.formData()).get("choice") === "allow") {
    if (!(await authorized())) return page(client, true);
    url.searchParams.set("code", await issue(p.get("code_challenge")!, client));
  } else url.searchParams.set("error", "access_denied");
  return new Response(null, {
    status: 303,
    headers: { ...headers, Location: url.href },
  });
}
