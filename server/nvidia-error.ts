// Provider errors may echo prompts, credentials or entire request bodies.
// Only emit locally defined labels, never arbitrary strings from the response.
const reasons: [string, RegExp][] = [
  ["context_length", /context.length|too many tokens|context window|token limit/i],
  ["unsupported", /unsupported|not supported|does not support|not permitted|extra_forbidden|unrecognized|unknown (field|parameter)/i],
  ["missing", /required|missing/i],
  ["unavailable", /not found|unavailable|not exist|deprecat|retired/i],
  ["quota", /quota|credits|rate.limit|capacity/i],
  ["access", /unauthorized|forbidden|permission|access denied|authentication/i],
  ["policy", /moderation|content.filter|safety|guardrail|blocked/i],
  ["range", /out of range|greater than|less than|must be between|at most/i],
  ["invalid", /invalid|bad.request|validation|malformed/i],
];

const fields = [
  "enable_thinking", "chat_template_kwargs", "max_tokens", "temperature",
  "messages", "role", "model", "stream", "top_p", "response_format",
];

async function readError(response: Response) {
  const reader = response.body?.getReader();
  if (!reader) return "";
  const decoder = new TextDecoder();
  let text = "";
  try {
    while (text.length < 16384) {
      const { done, value } = await reader.read();
      if (done) break;
      text += decoder.decode(value.subarray(0, 16384), { stream: true });
    }
  } catch {
    // Retain the HTTP status even if the error stream aborts.
  } finally {
    void reader.cancel().catch(() => {});
  }
  return text.slice(0, 16384);
}

export async function describeNvidiaError(response: Response) {
  const raw = await readError(response);
  let format = raw ? "text" : "empty";
  let evidence = raw;
  let code = "unknown";
  let shape = "none";
  let statusCode = "none";
  try {
    const body = JSON.parse(raw);
    format = "json";
    const error = body?.error ?? body;
    const knownCodes = [
      "invalid_request_error", "invalid_value", "unsupported_parameter",
      "context_length_exceeded", "model_not_found", "invalid_api_key",
      "rate_limit_exceeded", "insufficient_quota", "BadRequestError",
      "extra_forbidden", "value_error", "missing", "invalid_request",
    ];
    const detail = error?.detail ?? body?.detail;
    shape = Array.isArray(detail) ? "validation_list" : detail != null ? "detail"
      : body?.error != null ? "error" : body?.message != null ? "message" : "other";
    const numeric = error?.code ?? error?.status ?? body?.status;
    if ((typeof numeric === "number" || typeof numeric === "string") && /^[45]\d\d$/.test(String(numeric))) statusCode = String(numeric);
    const issue = Array.isArray(detail) ? detail[0] : detail;
    code = knownCodes.find((name) =>
      [error?.code, error?.type, issue?.type].includes(name),
    ) ?? code;
    // Exclude validation "input" values, which may contain the full prompt.
    evidence = [
      error?.type, error?.code, error?.param, error?.message, error?.title,
      issue?.type, issue?.msg, issue?.message,
      ...(Array.isArray(issue?.loc) ? issue.loc : []),
      issue, error, body?.title, body?.message,
    ].filter((v) => typeof v === "string").join(" ");
  } catch {
    // Non-JSON errors are classified using the same fixed labels.
  }
  // Distinguish generic 404s from named resources without logging provider text.
  const signatures: [string, RegExp][] = [
    ["generic_not_found", /^\s*(?:404[ :.-]*)?(?:page )?not found[.!]?\s*$/i],
    ["model_missing", /model.{0,100}(?:not found|does not exist|unknown|unavailable)|unknown model|model_not_found/i],
    ["function_missing", /function.{0,100}(?:not found|does not exist|unavailable|inactive)/i],
    ["route_missing", /no route|(?:route|endpoint|path).{0,80}not found|cannot post/i],
    ["deployment_missing", /no active (?:deployment|instance)|deployment.{0,80}not found/i],
    ["permission", /not authorized|not entitled|permission|access denied|forbidden/i],
    ["retired", /deprecat|retired|decommissioned/i],
  ];
  const matches = signatures.filter(([, pattern]) => pattern.test(evidence)).map(([name]) => name);
  const tokens = new Set(evidence.toLowerCase().split(/[^a-z0-9_]+/));
  const labels = reasons.filter(([, pattern]) => pattern.test(evidence)).map(([name]) => name);
  if (labels.length > 1 && labels.at(-1) === "invalid") labels.pop();
  const params = fields.filter((field) => tokens.has(field));
  return `NVIDIA ${response.status} format=${format} code=${code} reasons=${labels.join(",") || "unknown"} fields=${params.join(",") || "none"} shape=${shape} providerStatus=${statusCode} signature=${matches.join(",") || "unknown"} bodyChars=${raw.length}`;
}
