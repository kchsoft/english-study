// node --conditions=react-server --import tsx --test tests/conversation-drafts.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import {
  manualCard,
  conversation,
} from "../server/application/conversation.ts";
import { generateConversation } from "../server/llm.ts";
const korean = "검토해 주시겠어요?";
test("Only manual saving accepts an incomplete card", () => {
  assert.deepEqual(manualCard({ korean }), {
    korean,
    english: "",
    phrases: [],
  });
  assert.throws(() => conversation({ korean, english: "", phrases: [] }));
  assert.throws(() => manualCard({ korean: "  " }));
  assert.throws(() =>
    manualCard({ korean, phrases: Array(6).fill({ phrase: "test" }) }),
  );
});
test("Fill keeps manual text and definitions, completes missing meanings and skips duplicates", async (t) => {
  const original = process.env.NVIDIA_API_KEY;
  process.env.NVIDIA_API_KEY = "mock";
  t.after(() => {
    if (original === undefined) delete process.env.NVIDIA_API_KEY;
    else process.env.NVIDIA_API_KEY = original;
  });
  const input = manualCard({
    korean,
    english: "Could you take a look?",
    phrases: [
      { phrase: "Could you", meaning: "해 주시겠어요?" },
      { phrase: "look at" },
    ],
  });
  const item = { phrase: "take a look", meaning: "살펴보다" };
  const data = {
    english: "Ignored",
    phrases: [{ phrase: "could you", meaning: "가능할까요?" }, item],
    meanings: ["보다"],
  };
  t.mock.method(globalThis, "fetch", async () =>
    Response.json({
      choices: [{ message: { content: JSON.stringify(data) } }],
    }),
  );
  assert.deepEqual(await generateConversation(input), {
    ...input,
    phrases: [input.phrases[0], { phrase: "look at", meaning: "보다" }, item],
  });
});
