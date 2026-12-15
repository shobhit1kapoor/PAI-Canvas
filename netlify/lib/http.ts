import { z } from "zod"


/** Safe public errors; provider and database diagnostics stay server-side. */
export class HttpError extends Error {
  constructor(public status: number, message: string) { super(message) }
}


/** Reject cross-origin writes while allowing normal same-origin fetches. */
export function requireSameOrigin(request: Request): void {
  const origin = request.headers.get("origin")
  if (origin && origin !== new URL(request.url).origin) throw new HttpError(403, "This request must come from PAI Canvas.")
  if (request.headers.get("sec-fetch-site") === "cross-site") throw new HttpError(403, "Cross-site request rejected.")
}


/** Read a bounded JSON body, including when Content-Length is absent or forged. */
export async function readJson<T>(request: Request, schema: z.ZodType<T>, maxBytes = 4_500_000): Promise<T> {
  if (!request.headers.get("content-type")?.includes("application/json")) throw new HttpError(415, "Send JSON content.")
  const reader = request.body?.getReader()
  if (!reader) throw new HttpError(400, "Request body is missing.")
  const chunks: Uint8Array[] = []
  let size = 0
  try {
    for (;;) {
      const { value, done } = await reader.read()
      if (done) break
      size += value.byteLength
      if (size > maxBytes) { await reader.cancel(); throw new HttpError(413, "This workspace or request is too large to upload.") }
      chunks.push(value)
    }
  } finally { reader.releaseLock() }
  let json: unknown
  try { json = JSON.parse(Buffer.concat(chunks).toString("utf8")) } catch { throw new HttpError(400, "Request body is not valid JSON.") }
  const result = schema.safeParse(json)
  if (!result.success) throw new HttpError(400, result.error.issues[0]?.message ?? "Invalid request.")
  return result.data
}


/** JSON API envelope with private, uncached responses by default. */
export function json(data: unknown, status = 200, headers: HeadersInit = {}): Response {
  return Response.json({ data }, { status, headers: { "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff", ...headers } })
}


/** Translate unexpected failures into actionable messages without disclosing secrets. */
export function failure(error: unknown): Response {
  if (error instanceof HttpError) return Response.json({ error: error.message }, { status: error.status, headers: { "Cache-Control": "no-store" } })
  console.error("PAI runtime request failed", error instanceof Error ? error.name : "unknown")
  return Response.json({ error: "The service is temporarily unavailable. Your local work is safe; please retry." }, { status: 503, headers: { "Cache-Control": "no-store" } })
}
