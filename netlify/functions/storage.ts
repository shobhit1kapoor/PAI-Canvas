import { getStore } from "@netlify/blobs"
import { HttpError, failure } from "../lib/http.ts"
import { requireBackend } from "../lib/backend-auth.ts"


/** Durable private file chunks; manifests are written last by the Python service. */
export default async function storage(request: Request): Promise<Response> {
  try {
    await requireBackend(request)
    const key = new URL(request.url).searchParams.get("key") ?? ""
    if (!/^[a-f0-9]{64}\/(manifest|[a-f0-9]{32}\/\d{1,6})$/.test(key)) throw new HttpError(400, "Invalid storage key.")
    const store = getStore({ name: "pai-backend-files", consistency: "strong" })
    if (request.method === "GET") {
      const value = await store.get(key, { type: "arrayBuffer" })
      if (value === null) throw new HttpError(404, "File not found.")
      return new Response(value, { headers: { "Content-Type": "application/octet-stream", "Cache-Control": "no-store" } })
    }
    if (request.method !== "PUT") throw new HttpError(405, "Method not allowed.")
    const reader = request.body?.getReader()
    if (!reader) throw new HttpError(400, "Missing file content.")
    const parts: Uint8Array[] = []
    let size = 0
    try {
      for (;;) {
        const { value, done } = await reader.read()
        if (done) break
        size += value.byteLength
        if (size > 3_000_000) { await reader.cancel(); throw new HttpError(413, "File chunk is too large.") }
        parts.push(value)
      }
    } finally { reader.releaseLock() }
    await store.set(key, Buffer.concat(parts))
    return new Response(null, { status: 204 })
  } catch (error) { return failure(error) }
}
