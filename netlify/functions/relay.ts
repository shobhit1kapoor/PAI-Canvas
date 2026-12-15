import { z } from "zod"
import { HttpError, failure, readJson } from "../lib/http.ts"
import { requireBackend } from "../lib/backend-auth.ts"


/** Server-to-server Gateway relay for the complete Python agent stack. */
export default async function relay(request: Request): Promise<Response> {
  try {
    await requireBackend(request)
    const path = new URL(request.url).pathname.replace(/^.*\/relay\/?/, "").replace(/^v1\//, "")
    if (request.method !== "POST" || !["chat/completions", "responses", "embeddings"].includes(path)) throw new HttpError(404, "Endpoint not found.")
    const base = process.env.OPENAI_BASE_URL
    const key = process.env.OPENAI_API_KEY
    if (!base || !key || new URL(base).hostname === "api.openai.com") throw new HttpError(503, "Netlify AI Gateway is not configured.")
    const body = JSON.stringify(await readJson(request, z.record(z.string(), z.unknown())))
    const response = await fetch(`${base.replace(/\/$/, "")}/${path}`, {
      method: "POST", body, headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      signal: AbortSignal.any([request.signal, AbortSignal.timeout(110_000)]),
    })
    if (!response.ok) throw new HttpError(response.status === 429 ? 429 : 502, "The AI Gateway could not complete this request.")
    return new Response(response.body, { headers: { "Content-Type": response.headers.get("content-type") ?? "application/json", "Cache-Control": "no-store" } })
  } catch (error) { return failure(error) }
}
