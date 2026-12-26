import Anthropic from "@anthropic-ai/sdk";
import { GoogleGenAI, type Content, type GenerateContentResponse, type Part } from "@google/genai";

/**
 * One place that decides which language model the agents use.
 *
 * - GEMINI_API_KEY set (free tier from Google AI Studio): Gemini through the official @google/genai SDK.
 * - ANTHROPIC_API_KEY set (sk-ant-...): Claude through @anthropic-ai/sdk.
 * - Neither: getLlm() returns null and every agent uses its built-in rule-based fallback.
 *
 * The agents are written against the Anthropic client shape (messages.create with tools). For Gemini this
 * file provides a small adapter with the same shape, so the agent loops are identical for both providers.
 */
export type Llm = { client: Anthropic; model: string; provider: "gemini" | "anthropic" };

const looksReal = (v?: string) => !!v && v.trim().length >= 20 && !/\s/.test(v.trim()) && !/your|here|example|xxx|placeholder/i.test(v);

export function getLlm(): Llm | null {
  const pref = process.env.LLM_PROVIDER?.trim().toLowerCase();
  const gemini = process.env.GEMINI_API_KEY?.trim();
  const anthropic = process.env.ANTHROPIC_API_KEY?.trim();

  if (looksReal(gemini) && pref !== "anthropic") return { client: geminiClient(gemini!), model: "gemini", provider: "gemini" };
  if (anthropic?.startsWith("sk-ant-") && pref !== "gemini") {
    return {
      client: new Anthropic({ apiKey: anthropic, baseURL: "https://api.anthropic.com", timeout: 25_000, maxRetries: 1 }),
      model: process.env.ANTHROPIC_MODEL || "claude-sonnet-5-5",
      provider: "anthropic",
    };
  }
  return null;
}

// ------------------------------------------------------------- Gemini adapter

// Tried in order when a model name is not found; the first one that works is remembered.
const modelCandidates = () =>
  [...new Set([process.env.GEMINI_MODEL?.trim(), "gemini-flash-latest", "gemini-2.5-flash", "gemini-3.5-flash"].filter(Boolean) as string[])];
let workingModel: string | null = null;

type AnyBlock = Record<string, unknown> & { type: string };
const isRealId = (id: string) => !id.startsWith("call_");

export function toContents(messages: Anthropic.MessageParam[]): Content[] {
  const nameById = new Map<string, string>();
  const out: Content[] = [];
  for (const m of messages) {
    if (typeof m.content === "string") {
      out.push({ role: m.role === "assistant" ? "model" : "user", parts: [{ text: m.content }] });
      continue;
    }
    const parts: Part[] = [];
    for (const raw of m.content as unknown as AnyBlock[]) {
      if (raw.type === "text") parts.push({ text: String(raw.text) });
      else if (raw.type === "tool_use") {
        const id = String(raw.id);
        nameById.set(id, String(raw.name));
        parts.push({
          functionCall: { ...(isRealId(id) ? { id } : {}), name: String(raw.name), args: (raw.input ?? {}) as Record<string, unknown> },
          ...(raw._sig ? { thoughtSignature: String(raw._sig) } : {}),
        });
      } else if (raw.type === "tool_result") {
        const id = String(raw.tool_use_id);
        const text = typeof raw.content === "string" ? raw.content : JSON.stringify(raw.content);
        let output: unknown = text;
        try { output = JSON.parse(text); } catch { /* keep as text */ }
        parts.push({ functionResponse: { ...(isRealId(id) ? { id } : {}), name: nameById.get(id) ?? "tool", response: { output } } });
      }
    }
    out.push({ role: m.role === "assistant" ? "model" : "user", parts });
  }
  return out;
}

export function fromResponse(res: GenerateContentResponse): Anthropic.Message {
  const parts = res.candidates?.[0]?.content?.parts ?? [];
  const content: AnyBlock[] = [];
  let n = 0;
  for (const p of parts) {
    if (p.functionCall) {
      content.push({
        type: "tool_use", id: p.functionCall.id ?? `call_${Date.now()}_${n++}`, name: p.functionCall.name ?? "",
        input: p.functionCall.args ?? {}, _sig: p.thoughtSignature, // kept so Gemini 3 models get their thought signature back
      });
    } else if (p.text && !p.thought) {
      content.push({ type: "text", text: p.text });
    }
  }
  return {
    id: "gemini", type: "message", role: "assistant", model: "gemini", content,
    stop_reason: content.some((c) => c.type === "tool_use") ? "tool_use" : "end_turn",
    stop_sequence: null, usage: { input_tokens: 0, output_tokens: 0 },
  } as unknown as Anthropic.Message;
}

function geminiClient(apiKey: string): Anthropic {
  // A slow or unreachable API must not freeze the chat: give up after 25 s and let the agent use its built-in mode.
  const ai = new GoogleGenAI({ apiKey, httpOptions: { timeout: 25_000 } });

  const create = async (params: { system?: string; tools?: Anthropic.Tool[]; messages: Anthropic.MessageParam[] }) => {
    const contents = toContents(params.messages);
    const config = {
      systemInstruction: params.system,
      maxOutputTokens: 4096, // thinking models spend part of this budget before answering
      ...(params.tools?.length
        ? { tools: [{ functionDeclarations: params.tools.map((t) => ({ name: t.name, description: t.description, parametersJsonSchema: t.input_schema })) }] }
        : {}),
    };
    let lastError: unknown;
    for (const model of workingModel ? [workingModel] : modelCandidates()) {
      try {
        const res = await ai.models.generateContent({ model, contents, config });
        workingModel = model;
        return fromResponse(res);
      } catch (e) {
        lastError = e;
        if ((e as { status?: number }).status !== 404) throw e; // only a missing model name is worth retrying
      }
    }
    throw lastError;
  };

  return { messages: { create } } as unknown as Anthropic;
}
