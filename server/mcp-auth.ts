import "server-only";
import { createHash, createHmac, randomBytes } from "node:crypto";
import { pool } from "./postgres/repository";

export const issuer = "https://english-study3.vercel.app";
export const resource = issuer + "/api/mcp";
export const clientId = "https://chatgpt.com/oauth/client.json";
export const callback = "https://chatgpt.com/connector_platform_oauth_redirect";
export const scope = "conversation:create";
export const metadata =
  issuer + "/.well-known/oauth-protected-resource/api/mcp";
export const challenge =
  'Bearer resource_metadata="' + metadata + '", scope="' + scope + '"';
const random = () => randomBytes(32).toString("base64url");
function digest(value: string) {
  if (!process.env.OWNER_KEY) throw Error("Missing configuration");
  return createHmac("sha256", process.env.OWNER_KEY)
    .update("mcp/" + value)
    .digest("hex");
}
export function validRequest(p: URLSearchParams) {
  const scopes = (p.get("scope") || scope).split(" ");
  return (
    p.get("client_id") === clientId &&
    p.get("redirect_uri") === callback &&
    p.get("response_type") === "code" &&
    p.get("code_challenge_method") === "S256" &&
    /^[a-zA-Z0-9_-]{43}$/.test(p.get("code_challenge") || "") &&
    !!p.get("state") &&
    scopes.includes(scope) &&
    scopes.every((s) => s === scope || s === "offline_access") &&
    p.getAll("resource").every((r) => r === resource)
  );
}
export async function issue(pkce: string) {
  const code = random();
  await pool().query(
    "DELETE FROM phrasebook_private.mcp_grants WHERE expires_at<=now()",
  );
  await pool().query(
    "INSERT INTO phrasebook_private.mcp_grants(code_hash,challenge) VALUES($1,$2)",
    [digest(code), pkce],
  );
  return code;
}
export async function exchange(p: URLSearchParams) {
  if (
    p.get("client_id") !== clientId ||
    p.getAll("resource").some((r) => r !== resource)
  )
    return null;
  const access = random(),
    refresh = random();
  const tokens = [digest(access), digest(refresh)];
  let result;
  if (p.get("grant_type") === "authorization_code") {
    const verifier = p.get("code_verifier") || "";
    if (
      !p.get("code") ||
      p.get("redirect_uri") !== callback ||
      !/^[-A-Za-z0-9._~]{43,128}$/.test(verifier)
    )
      return null;
    result = await pool().query(
      `UPDATE phrasebook_private.mcp_grants
      SET code_hash=NULL,access_hash=$1,refresh_hash=$2,access_until=now()+interval '1 hour',expires_at=now()+interval '30 days'
      WHERE code_hash=$3 AND challenge=$4 AND expires_at>now()`,
      [
        ...tokens,
        digest(p.get("code")!),
        createHash("sha256").update(verifier).digest("base64url"),
      ],
    );
  } else if (
    p.get("grant_type") === "refresh_token" &&
    p.get("refresh_token")
  ) {
    result = await pool().query(
      `UPDATE phrasebook_private.mcp_grants SET access_hash=$1,refresh_hash=$2,access_until=now()+interval '1 hour'
      WHERE refresh_hash=$3 AND expires_at>now()`,
      [...tokens, digest(p.get("refresh_token")!)],
    );
  } else return null;
  return result.rowCount === 1
    ? {
        access_token: access,
        refresh_token: refresh,
        token_type: "Bearer",
        expires_in: 3600,
        scope,
      }
    : null;
}
export async function canSave(header: string | null) {
  const token = /^Bearer ([\w-]{43})$/i.exec(header ?? "")?.[1];
  if (!token) return false;
  return (
    (
      await pool().query(
        "SELECT 1 FROM phrasebook_private.mcp_grants WHERE access_hash=$1 AND access_until>now() AND expires_at>now()",
        [digest(token)],
      )
    ).rowCount === 1
  );
}
