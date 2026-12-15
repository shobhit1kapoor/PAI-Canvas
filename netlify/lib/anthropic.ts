import Anthropic from "@anthropic-ai/sdk"
import type { ContentBlockParam, MessageParam, Tool } from "@anthropic-ai/sdk/resources/messages"
import { HttpError, json } from "./http.ts"

type Body = { messages: Record<string, unknown>[]; tools?: { function: Record<string, unknown> }[] }


/** Preserve the browser agent's messages, tool results, and images on Claude's native API. */
export function anthropicInput(body: Body): { messages: MessageParam[]; system: string; tools?: Tool[] } {
  const messages: MessageParam[] = []
  const system: string[] = []
  for (const message of body.messages) {
    if (message.role === "system") { system.push(String(message.content ?? "")); continue }
    const content: ContentBlockParam[] = []
    if (message.role === "tool") {
      if (typeof message.tool_call_id !== "string") throw new HttpError(400, "Tool results need their original call identity.")
      content.push({ type: "tool_result", tool_use_id: message.tool_call_id, content: String(message.content ?? "") })
    } else if (typeof message.content === "string" && message.content) content.push({ type: "text", text: message.content })
    else if (Array.isArray(message.content)) {
      for (const part of message.content as Record<string, unknown>[]) {
        if (part.type === "text" && typeof part.text === "string") content.push({ type: "text", text: part.text })
        if (part.type === "image_url") {
          const url = (part.image_url as { url?: string } | undefined)?.url
          if (!url) throw new HttpError(400, "Image content is missing its URL.")
          const data = /^data:(image\/(?:png|jpeg|gif|webp));base64,(.+)$/s.exec(url)
          content.push({ type: "image", source: data
            ? { type: "base64", media_type: data[1] as "image/png", data: data[2] }
            : { type: "url", url } })
        }
      }
    }
    if (Array.isArray(message.tool_calls)) for (const call of message.tool_calls as { id: string; function: { name: string; arguments: string } }[]) {
      let input: unknown
      try { input = JSON.parse(call.function.arguments) } catch { throw new HttpError(400, "Tool arguments must be valid JSON.") }
      content.push({ type: "tool_use", id: call.id, name: call.function.name, input })
    }
    if (content.length) messages.push({ role: message.role === "assistant" ? "assistant" : "user", content })
  }
  return {
    messages, system: system.join("\n\n"),
    ...(body.tools?.length ? { tools: body.tools.map(({ function: fn }) => ({
      name: String(fn.name), description: typeof fn.description === "string" ? fn.description : undefined,
      input_schema: (fn.parameters ?? { type: "object", properties: {} }) as Tool["input_schema"],
    })) } : {}),
  }
}


/** Stream native Claude events into the same NDJSON contract as the existing browser agent. */
export async function anthropicGateway(body: Body, model: string, streaming: boolean, signal: AbortSignal): Promise<Response> {
  const apiKey = process.env.ANTHROPIC_API_KEY
  const baseURL = process.env.ANTHROPIC_BASE_URL
  if (!apiKey || !baseURL || new URL(baseURL).hostname === "api.anthropic.com") throw new HttpError(503, "Claude requires the Netlify AI Gateway configuration.")
  const client = new Anthropic({ apiKey, baseURL, timeout: 90_000, maxRetries: 1 })
  const params = { ...anthropicInput(body), model, max_tokens: 8192 }
  if (!streaming) {
    const response = await client.messages.create(params, { signal })
    if (response.stop_reason === "max_tokens") throw new HttpError(502, "The model response reached its length limit. Try a smaller task.")
    const content = response.content.filter(block => block.type === "text").map(block => block.text).join("")
    const calls = response.content.filter(block => block.type === "tool_use").map(block => ({ id: block.id, type: "function", function: { name: block.name, arguments: JSON.stringify(block.input) } }))
    return json({ choices: [{ message: { role: "assistant", content: content || null, ...(calls.length ? { tool_calls: calls } : {}) } }] })
  }
  const upstream = await client.messages.create({ ...params, stream: true }, { signal })
  const encoder = new TextEncoder()
  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      let text = ""
      let finished = false
      const calls = new Map<number, { id: string; type: "function"; function: { name: string; arguments: string } }>()
      const send = (event: unknown) => controller.enqueue(encoder.encode(`${JSON.stringify(event)}\n`))
      try {
        for await (const event of upstream) {
          if (event.type === "content_block_start" && event.content_block.type === "text" && event.content_block.text) {
            text += event.content_block.text
            send({ type: "delta", text: event.content_block.text })
          } else if (event.type === "content_block_start" && event.content_block.type === "tool_use") {
            const block = event.content_block
            calls.set(event.index, { id: block.id, type: "function", function: { name: block.name, arguments: "" } })
            send({ type: "tool_start", name: block.name, id: block.id })
          } else if (event.type === "content_block_delta") {
            if (event.delta.type === "text_delta") { text += event.delta.text; send({ type: "delta", text: event.delta.text }) }
            if (event.delta.type === "input_json_delta") {
              const call = calls.get(event.index)
              if (!call) throw new Error("Missing tool call start.")
              call.function.arguments += event.delta.partial_json
            }
          } else if (event.type === "message_delta" && event.delta.stop_reason === "max_tokens") throw new Error("The model response reached its length limit. Try a smaller task.")
          else if (event.type === "message_stop") finished = true
        }
        if (!finished) throw new Error("The AI connection ended early. Retry your request.")
        const toolCalls = [...calls.entries()].sort(([a], [b]) => a - b).map(([, call]) => ({ ...call, function: { ...call.function, arguments: call.function.arguments || "{}" } }))
        send({ type: "final", message: { role: "assistant", content: text || null, ...(toolCalls.length ? { tool_calls: toolCalls } : {}) } })
        controller.close()
      } catch (error) {
        try { send({ type: "error", message: error instanceof Error && error.message.startsWith("The ") ? error.message : "AI generation was interrupted. Your canvas content is safe; please retry." }); controller.close() } catch { /* browser cancelled */ }
      }
    },
    cancel() { upstream.controller.abort() },
  })
  return new Response(stream, { headers: { "Content-Type": "application/x-ndjson; charset=utf-8", "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" } })
}
