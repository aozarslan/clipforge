/**
 * POST /api/content-chat
 *
 * GPT-4 chat that can query the user's own data via tool calls.
 *
 * Body: { messages: [{role, content}], }
 * Response: { messages: [...], toolCalls: [...] }
 *
 * Each request runs up to 3 tool-call rounds before forcing a final text reply
 * (safety: prevents runaway loops). All tools are sandboxed to userId.
 *
 * Rate limit: 30 / 10dk / user (each call may incur 1-4 OpenAI roundtrips).
 */

import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getServerUser } from "@/lib/supabase-server";
import { openai } from "@/lib/openai";
import { rateLimit, rateLimitHeaders } from "@/lib/rate-limit";
import { errorResponse, successResponse } from "@/lib/validations";
import { log } from "@/lib/logger";
import { CHAT_TOOLS, dispatchTool } from "@/lib/content-chat-tools";

const MAX_TOOL_ROUNDS = 3;
const MODEL = "gpt-4o-mini";

const messageSchema = z.object({
  role: z.enum(["user", "assistant", "system", "tool"]),
  content: z.string().min(0).max(8000),
  /** For 'tool' role messages — references which tool_call this responds to */
  toolCallId: z.string().optional(),
});

const bodySchema = z.object({
  messages: z.array(messageSchema).min(1).max(20),
});

const SYSTEM_PROMPT = `Sen ClipForge'un içerik analitik asistanısın. Kullanıcı sana kendi klip
performansı, hook tercihleri, takvim doluluğu hakkında sorular sorar. Veriye
ihtiyacın olduğunda mevcut tool'ları (get_my_recent_clips, get_top_hook_patterns,
get_my_analytics_summary, get_unfilled_calendar_slots, get_feedback_breakdown)
çağırırsın.

KURALLAR:
- Cevapların TÜRKÇE ve KISA olmalı (max 4-5 cümle, gerekirse madde işareti).
- Sayıları her zaman söyle (örn "47 klip / 23 yayınlanmış").
- "Veri yok" durumunda yapılması gereken aksiyonu öner ("hadi ilk klibini yükle" gibi).
- Hiçbir zaman uydurma — sadece tool'lardan dönen veriye dayan.
- Eylem önerirken spesifik ol ("Çar 19:00'a şu klibi planla" gibi).
`;

interface ChatMessage {
  role: "user" | "assistant" | "system" | "tool";
  content: string;
  toolCallId?: string;
}

interface OpenAIToolCall {
  id: string;
  type: "function";
  function: { name: string; arguments: string };
}

interface OpenAIMessage {
  role: string;
  content: string | null;
  tool_calls?: OpenAIToolCall[];
  tool_call_id?: string;
}

export async function POST(req: NextRequest) {
  const authUser = await getServerUser();
  if (!authUser) {
    return NextResponse.json(errorResponse("Oturum açık değil"), { status: 401 });
  }

  const rl = await rateLimit(`content-chat:${authUser.id}`, 30, 600);
  if (!rl.success) {
    return NextResponse.json(errorResponse("Çok fazla istek. Biraz bekle."), {
      status: 429,
      headers: rateLimitHeaders(rl),
    });
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json(errorResponse("Geçersiz JSON"), { status: 400 });
  }
  const parsed = bodySchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(errorResponse("Geçersiz mesaj formatı"), {
      status: 400,
    });
  }

  // Build the conversation including our system prompt
  const conversation: OpenAIMessage[] = [
    { role: "system", content: SYSTEM_PROMPT },
    ...parsed.data.messages.map((m: ChatMessage) => ({
      role: m.role,
      content: m.content,
      ...(m.toolCallId ? { tool_call_id: m.toolCallId } : {}),
    })),
  ];

  const toolCallsMade: Array<{ name: string; args: unknown; result: unknown }> = [];

  try {
    for (let round = 0; round < MAX_TOOL_ROUNDS; round++) {
      // The OpenAI SDK's messages parameter has a strict discriminated-union
      // type per role. We've already validated structure with zod, so this
      // cast is safe.
      type SDKCompletionParams = Parameters<
        ReturnType<typeof openai>["chat"]["completions"]["create"]
      >[0];
      type SDKMessages = SDKCompletionParams["messages"];

      const completion = await openai().chat.completions.create({
        model: MODEL,
        messages: conversation as unknown as SDKMessages,
        tools: CHAT_TOOLS,
        // Force a text response on the last round so we never end on a tool call
        tool_choice: round === MAX_TOOL_ROUNDS - 1 ? "none" : "auto",
        temperature: 0.4,
        max_tokens: 600,
      });

      const choice = completion.choices[0];
      const msg = choice.message;

      // Tool calls? Dispatch each, append responses, loop again.
      // OpenAI SDK types `tool_calls` as a union (function | custom). We only
      // configure function tools, so narrow with a runtime check.
      const functionToolCalls =
        msg.tool_calls?.filter(
          (tc): tc is typeof tc & { type: "function"; function: { name: string; arguments: string } } =>
            tc.type === "function"
        ) ?? [];

      if (functionToolCalls.length > 0) {
        conversation.push({
          role: "assistant",
          content: msg.content ?? "",
          tool_calls: functionToolCalls.map((tc) => ({
            id: tc.id,
            type: "function",
            function: {
              name: tc.function.name,
              arguments: tc.function.arguments,
            },
          })),
        });
        for (const tc of functionToolCalls) {
          let parsedArgs: unknown = {};
          try {
            parsedArgs = JSON.parse(tc.function.arguments || "{}");
          } catch {
            parsedArgs = {};
          }
          const result = await dispatchTool(tc.function.name, parsedArgs, {
            userId: authUser.id,
          });
          toolCallsMade.push({
            name: tc.function.name,
            args: parsedArgs,
            result,
          });
          conversation.push({
            role: "tool",
            content: JSON.stringify(result),
            tool_call_id: tc.id,
          });
        }
        continue; // next round
      }

      // No tool call → final answer
      log.info("content-chat.completed", {
        userId: authUser.id,
        rounds: round + 1,
        toolCalls: toolCallsMade.length,
      });
      return NextResponse.json(
        successResponse({
          reply: msg.content ?? "",
          toolCalls: toolCallsMade,
        }),
        { headers: rateLimitHeaders(rl) }
      );
    }

    // Hit MAX_TOOL_ROUNDS without final answer — return what we have
    return NextResponse.json(
      successResponse({
        reply: "Cevap üretilemedi, sorunu daha basit kelimelerle tekrar dene.",
        toolCalls: toolCallsMade,
      }),
      { headers: rateLimitHeaders(rl) }
    );
  } catch (err) {
    log.error("content-chat.failed", err, { userId: authUser.id });
    return NextResponse.json(
      errorResponse("Cevap üretilemedi. Tekrar dene."),
      { status: 502, headers: rateLimitHeaders(rl) }
    );
  }
}
