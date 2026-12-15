import { createServer } from "node:http"
import { Readable } from "node:stream"
import { handleGateway } from "../netlify/lib/gateway.ts"
import { handleWorkspace } from "../netlify/lib/workspace.ts"


/** Run the actual Netlify handlers locally against configured real services. */
const server = createServer(async (incoming, outgoing) => {
  try {
    const controller = new AbortController()
    incoming.once("aborted", () => controller.abort())
    outgoing.once("close", () => controller.abort())
    const url = new URL(incoming.url ?? "/", `http://${incoming.headers["x-forwarded-host"] ?? incoming.headers.host}`)
    const request = new Request(url, {
      method: incoming.method, headers: incoming.headers as HeadersInit, signal: controller.signal,
      ...(!["GET", "HEAD"].includes(incoming.method ?? "GET") ? { body: Readable.toWeb(incoming) as ReadableStream, duplex: "half" } : {}),
    } as RequestInit)
    const response = url.pathname.startsWith("/api/gateway/") ? await handleGateway(request)
      : url.pathname.startsWith("/api/workspace/") ? await handleWorkspace(request)
        : new Response("Not found", { status: 404 })
    outgoing.writeHead(response.status, Object.fromEntries(response.headers))
    if (response.body) Readable.fromWeb(response.body as Parameters<typeof Readable.fromWeb>[0]).pipe(outgoing)
    else outgoing.end()
  } catch { outgoing.writeHead(500); outgoing.end("Local API error") }
})
server.listen(Number(process.env.PAI_API_PORT ?? 8890), "127.0.0.1", () => console.log("PAI Netlify API: http://127.0.0.1:8890"))
