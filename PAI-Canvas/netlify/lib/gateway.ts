import OpenAI from "openai"
import type { ChatCompletionMessageParam, ChatCompletionTool } from "openai/resources/chat/completions"
import { z } from "zod"
import { failure, HttpError, json, readJson, requireSameOrigin } from "./http.ts"
import { reserveAiCall, session } from "./session.ts"
import modelCatalog from "./model-catalog.json" with { type: "json" }
import { anthropicGateway } from "./anthropic.ts"
import Anthropic from "@anthropic-ai/sdk"


/** Share the original model catalog with Netlify instead of shrinking the provider picker. */
export const gatewayModels = modelCatalog


const bodySchema = z.object({
  model: z.string().max(120).default("auto"),
  messages: z.array(z.looseObject({ role: z.enum(["system", "user", "assistant", "tool"]), content: z.unknown().optional() })).min(1).max(300),
  tools: z.array(z.looseObject({ type: z.literal("function"), function: z.looseObject({ name: z.string().min(1).max(100) }) })).max(40).optional(),
})


type Slot = { id: string; type: "function"; function: { name: string; arguments: string } }


/** Assemble indexed tool-call fragments without losing chunk-split names or arguments. */
export function foldToolDelta(slots: Map<number, Slot>, delta: { index: number; id?: string; function?: { name?: string; arguments?: string } }): Slot {
  const slot = slots.get(delta.index) ?? { id: "", type: "function", function: { name: "", arguments: "" } }
  if (delta.id) slot.id = delta.id
  if (delta.function?.name) slot.function.name += delta.function.name
  if (delta.function?.arguments) slot.function.arguments += delta.function.arguments
  slots.set(delta.index, slot)
  return slot
}


/** Create a gateway-only client; never silently fall back to direct provider billing. */
function gatewayClient(provider: "openai" | "openrouter"): OpenAI {
  const apiKey = provider === "openrouter" ? process.env.OPENROUTER_API_KEY : process.env.OPENAI_API_KEY
  const baseURL = provider === "openrouter" ? process.env.OPENROUTER_BASE_URL : process.env.OPENAI_BASE_URL
  if (!apiKey || !baseURL) throw new HttpError(503, "Managed AI is being connected. Your canvas is ready, and your own provider key can be used in Services.")
  if (["api.openai.com", "openrouter.ai"].includes(new URL(baseURL).hostname)) throw new HttpError(503, "The Netlify AI Gateway endpoint must be configured for managed AI.")
  return new OpenAI({ apiKey, baseURL, timeout: 90_000, maxRetries: 1 })
}


/** Serve the existing agent wire contract from Netlify's managed AI runtime. */
export async function handleGateway(request: Request): Promise<Response> {
  try {
    const path = new URL(request.url).pathname
    if (request.method === "GET" && path.endsWith("/models")) return json({ llm: gatewayModels })
    // Expose readiness without ever returning keys or provider URLs. This makes
    // hosted demo diagnostics useful while keeping the gateway credentials private.
    if (request.method === "GET" && path.endsWith("/status")) return json({
      providers: {
        openai: Boolean(process.env.OPENAI_API_KEY && process.env.OPENAI_BASE_URL),
        anthropic: Boolean(process.env.ANTHROPIC_API_KEY && process.env.ANTHROPIC_BASE_URL),
        openrouter: Boolean(process.env.OPENROUTER_API_KEY && process.env.OPENROUTER_BASE_URL),
        netlifyGateway: Boolean(process.env.NETLIFY_AI_GATEWAY_KEY && process.env.NETLIFY_AI_GATEWAY_URL),
      },
    })
    if (request.method !== "POST") throw new HttpError(405, "Method not allowed.")
    requireSameOrigin(request)
    const streaming = path.endsWith("/llm/stream")
    if (!streaming && !path.endsWith("/llm")) throw new HttpError(404, "Endpoint not found.")
    const body = await readJson(request, bodySchema)
    const model = body.model === "auto" ? "gpt-5.4-mini" : body.model
    const catalogModel = gatewayModels.find(m => m.id === model)
    if (!catalogModel) throw new HttpError(400, "Choose one of the available managed models, or use your own provider key.")
    const nativeClaude = catalogModel.routes.find(route => route.via === "anthropic")
    if (nativeClaude) {
      const visitor = await session(request)
      await reserveAiCall(visitor.id, request.headers.get("x-nf-client-connection-ip") ?? "local-development")
      return await anthropicGateway(body, nativeClaude.model, streaming, AbortSignal.any([request.signal, AbortSignal.timeout(95_000)]))
    }
    const route = catalogModel.routes.find(route => route.via === "openai") ?? catalogModel.routes.find(route => route.via === "openrouter")
    if (!route) throw new HttpError(400, "This provider model is available through your own key in Services.")
    const gatewayModel = route.model.replace(/:nitro$/, "")
    const client = gatewayClient(route.via === "openrouter" ? "openrouter" : "openai")
    const visitor = await session(request)
    await reserveAiCall(visitor.id, request.headers.get("x-nf-client-connection-ip") ?? "local-development")
    const params = {
      model: gatewayModel, messages: body.messages as ChatCompletionMessageParam[],
      ...(body.tools?.length ? { tools: body.tools as ChatCompletionTool[], tool_choice: "auto" as const } : {}),
      max_completion_tokens: 8192,
    }
    const signal = AbortSignal.any([request.signal, AbortSignal.timeout(95_000)])
    if (!streaming) {
      const response = await client.chat.completions.create(params, { signal })
      return json({ choices: response.choices.map(choice => ({ message: choice.message })) })
    }
    // Await initial headers so authentication/provider errors still return a non-200 response.
    const upstream = await client.chat.completions.create({ ...params, stream: true }, { signal })
    const encoder = new TextEncoder()
    const stream = new ReadableStream<Uint8Array>({
      async start(controller) {
        const slots = new Map<number, Slot>()
        const announced = new Set<number>()
        let content = ""
        let finished = false
        const send = (event: unknown) => controller.enqueue(encoder.encode(`${JSON.stringify(event)}\n`))
        try {
          for await (const chunk of upstream) {
            const choice = chunk.choices[0]
            if (!choice) continue
            if (choice.finish_reason) {
              if (choice.finish_reason === "length") throw new Error("The model response reached its length limit. Retry with a smaller task.")
              finished = true
            }
            const delta = choice.delta
            if (delta.content) { content += delta.content; send({ type: "delta", text: delta.content }) }
            for (const part of delta.tool_calls ?? []) {
              const slot = foldToolDelta(slots, part)
              if (slot.function.name && !announced.has(part.index)) {
                announced.add(part.index)
                send({ type: "tool_start", name: slot.function.name, id: slot.id })
              }
            }
          }
          if (!finished) throw new Error("The AI connection ended early. Retry your request.")
          const toolCalls = [...slots.entries()].sort(([a], [b]) => a - b).map(([, value]) => value)
          send({ type: "final", message: { role: "assistant", content: content || null, ...(toolCalls.length ? { tool_calls: toolCalls } : {}) } })
          controller.close()
        } catch (error) {
          // A typed error frame ensures an interrupted stream cannot masquerade as success.
          try { send({ type: "error", message: error instanceof Error && error.message.startsWith("The ") ? error.message : "AI generation was interrupted. Your existing canvas content is safe; please retry." }); controller.close() } catch { /* browser already cancelled */ }
        }
      },
      cancel() { upstream.controller.abort() },
    })
    return new Response(stream, { headers: { "Content-Type": "application/x-ndjson; charset=utf-8", "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" } })
  } catch (error) {
    if (error instanceof OpenAI.APIError || error instanceof Anthropic.APIError) return failure(new HttpError(error.status === 429 ? 429 : 502, error.status === 429 ? "The AI service is busy. Please retry shortly." : "The AI provider could not finish this request. Please retry."))
    return failure(error)
  }
}
