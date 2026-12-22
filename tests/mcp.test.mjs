import { test } from "node:test";
import assert from "node:assert/strict";
import {
  validRequest,
  clientId,
  siteClient,
  callback,
  resource,
  canSave,
} from "../server/mcp-auth.ts";
import { handleMcp } from "../server/mcp.ts";
test("OAuth is limited to registered clients, S256 and the production resource", async () => {
  const p = new URLSearchParams({
    client_id: clientId,
    redirect_uri: callback,
    response_type: "code",
    state: "state",
    code_challenge_method: "S256",
    code_challenge: "a".repeat(43),
    resource,
  });
  assert(validRequest(p));
  for (const [key, value] of Object.entries({
    client_id: "unknown",
    redirect_uri: "https://example.com",
    code_challenge_method: "plain",
    resource: "https://example.com",
    scope: "delete",
  })) {
    const invalid = new URLSearchParams(p);
    invalid.set(key, value);
    assert(!validRequest(invalid));
  }
  p.set("client_id", siteClient);
  assert(!validRequest(p));
  p.set("redirect_uri", siteClient + "/connected");
  assert(validRequest(p));
  p.set("client_id", clientId);
  assert(!validRequest(p));
  assert.equal(await canSave(null), false);
});
test("MCP exposes only card creation and validates the exact approved content", async () => {
  const saved = [];
  async function call(method, params = {}) {
    const request = new Request(resource, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        accept: "application/json, text/event-stream",
      },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
    });
    const response = await handleMcp(request, async (card) => {
      saved.push(card);
      return { id: "example" };
    });
    assert.equal(response.status, 200);
    return (await response.json()).result;
  }
  assert(
    (
      await call("initialize", {
        protocolVersion: "2025-06-18",
        capabilities: {},
        clientInfo: { name: "test", version: "1" },
      })
    ).capabilities.tools,
  );
  const name = "create_conversation";
  const { tools } = await call("tools/list");
  assert.deepEqual(
    tools.map((t) => t.name),
    [name],
  );
  assert.equal(tools[0].annotations.readOnlyHint, false);
  const card = {
    korean: "고마워요",
    english: "Thanks!",
    phrases: [{ phrase: "Thanks", meaning: "고마워요" }],
  };
  assert(
    (
      await call("tools/call", {
        name,
        arguments: { ...card, english: "Hello" },
      })
    ).isError,
  );
  assert.equal(saved.length, 0);
  assert.equal(
    (await call("tools/call", { name, arguments: card })).structuredContent.id,
    "example",
  );
  assert.deepEqual(saved, [card]);
});
