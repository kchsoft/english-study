import { test } from "node:test";
import assert from "node:assert/strict";
import { describeNvidiaError } from "../server/nvidia-error.ts";

for (const [body, expected] of [
  [JSON.stringify({error: {type: "invalid_request_error", message: "Unsupported parameter: enable_thinking SecretWord", param: "chat_template_kwargs"}}), /code=invalid_request_error reasons=unsupported fields=enable_thinking,chat_template_kwargs/],
  [JSON.stringify({detail: [{loc: ["body", "messages"], type: "missing", msg: "Field required", input: "SecretWord temperature"}]}), /code=missing reasons=missing fields=messages$/],
  ["SecretWord\nBearer nvapi-test context length exceeded", /format=text .*reasons=context_length/],
  ["", /format=empty/],
  [JSON.stringify({error: {code: "SecretWord", message: "SecretWord"}}), /code=unknown reasons=unknown/],
]) {
  test(String(expected), async () => {
    const log = await describeNvidiaError(new Response(body, {status: 400}));
    assert.match(log, /^NVIDIA 400 /);
    assert.match(log, expected);
    assert.doesNotMatch(log, /SecretWord|nvapi|Bearer|[\r\n]/);
  });
}
