import { ManagedLlmClient, type ManagedStreamLine } from "@/features/agent/engine/managed-client"
import { handleStreamingResponse } from "@/features/agent/utils/stream/digest"
import { netlifyFetch } from "./runtime"


/** Reuse the browser agent's proven wire adapter with Netlify as its model transport. */
export function gatewayLlmClient(model = "auto", signal?: AbortSignal): ManagedLlmClient {
  const post = async (path: string, body: unknown) => netlifyFetch(path, {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body), signal,
  })
  return new ManagedLlmClient(
    model,
    async body => (await (await post("/api/gateway/llm", body)).json()).data,
    async function* (body) {
      const response = await post("/api/gateway/llm/stream", body)
      for await (const event of handleStreamingResponse<ManagedStreamLine | { type: "error"; message: string }>(response)) {
        if (event.type === "error") throw new Error(event.message)
        yield event
      }
    },
  )
}
