import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { WebStandardStreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js";
import { z } from "zod";
import { conversation } from "./application/conversation";
import { scope } from "./mcp-auth";
import type { Conversation } from "../types/conversation";

export async function handleMcp(
  request: Request,
  save: (card: Conversation) => Promise<{ id: string }>,
) {
  const server = new McpServer(
    { name: "english-study", version: "1.0.0" },
    {
      instructions:
        "Show the exact Korean, English, and phrases with meanings before saving. Ask for explicit approval for each card. After edits ask again. Never save without approval.",
    },
  );
  server.registerTool(
    "create_conversation",
    {
      title: "나만의 회화 카드 저장",
      description:
        "Only after the user explicitly approves this exact card in chat, save it once. Show Korean, easy polite natural English and 1–5 exact English phrases with Korean meanings first. Ask again after any edits. Do not retry automatically.",
      inputSchema: {
        korean: z.string().trim().min(1).max(1000),
        english: z.string().trim().min(1).max(4000),
        phrases: z
          .array(
            z.object({
              phrase: z.string().trim().min(1).max(180),
              meaning: z.string().trim().min(1).max(300),
            }),
          )
          .min(1)
          .max(5),
      },
      annotations: {
        readOnlyHint: false,
        destructiveHint: false,
        openWorldHint: false,
        idempotentHint: false,
      },
      _meta: { securitySchemes: [{ type: "oauth2", scopes: [scope] }] },
    },
    async (input) => {
      let card;
      try {
        card = conversation(input);
      } catch {
        return {
          isError: true,
          content: [
            {
              type: "text",
              text: "영어 본문에서 중복 없이 표현을 선택하고 한국어 뜻을 확인하세요.",
            },
          ],
        };
      }
      try {
        const { id } = await save(card);
        return {
          content: [{ type: "text", text: "저장 완료 " + id }],
          structuredContent: { id },
        };
      } catch {
        return {
          isError: true,
          content: [
            {
              type: "text",
              text: "저장 여부를 확인할 수 없습니다. 자동으로 재시도하지 마세요.",
            },
          ],
        };
      }
    },
  );
  const transport = new WebStandardStreamableHTTPServerTransport({
    sessionIdGenerator: undefined,
    enableJsonResponse: true,
  });
  await server.connect(transport);
  try {
    return await transport.handleRequest(request);
  } finally {
    await server.close();
  }
}
