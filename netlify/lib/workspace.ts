import { randomBytes } from "node:crypto"
import { z } from "zod"
import { db } from "./database.ts"
import { digest, session } from "./session.ts"
import { failure, HttpError, json, readJson, requireSameOrigin } from "./http.ts"


const envelope = z.looseObject({
  version: z.literal(1),
  board: z.looseObject({ title: z.string().min(1).max(160) }),
  content: z.looseObject({ schemaVersion: z.number(), nodes: z.array(z.unknown()).max(10000), edges: z.array(z.unknown()).max(20000), groups: z.array(z.unknown()).max(2000) }),
  chats: z.array(z.unknown()).max(1000), messages: z.array(z.unknown()).max(10000),
  documents: z.array(z.unknown()).max(500), chunks: z.array(z.unknown()).max(20000),
  appletStates: z.array(z.unknown()).max(10000), memories: z.array(z.unknown()).max(1000),
})
const saveSchema = z.object({ id: z.uuid(), expectedRevision: z.number().int().min(0), envelope })


/** Private cloud snapshots and explicitly published read-only shares. */
export async function handleWorkspace(request: Request): Promise<Response> {
  try {
    const path = new URL(request.url).pathname.replace(/^.*\/(?:workspace)\/?/, "").replace(/\/$/, "")
    if (request.method !== "GET") requireSameOrigin(request)
    if (path === "session" && request.method === "POST") {
      const visitor = await session(request, true)
      return json({ ready: true }, 200, visitor.cookie ? { "Set-Cookie": visitor.cookie } : {})
    }
    const shared = /^shares\/([a-f0-9]{64})$/.exec(path)
    if (shared && request.method === "GET") {
      const rows = await db().sql`SELECT title, envelope, created_at FROM pai_board_shares WHERE token_hash = ${digest(shared[1])} AND revoked_at IS NULL`
      if (!rows[0]) throw new HttpError(404, "This shared workspace is unavailable or was revoked.")
      return json(rows[0])
    }
    const visitor = await session(request)
    if (path === "boards" && request.method === "GET") {
      const rows = await db().sql`SELECT id, title, revision, updated_at FROM pai_cloud_boards WHERE owner_id = ${visitor.id} ORDER BY updated_at DESC LIMIT 100`
      return json({ boards: rows })
    }
    if (path === "boards" && request.method === "PUT") {
      const body = await readJson(request, saveSchema)
      const payload = JSON.stringify(body.envelope)
      const rows = body.expectedRevision === 0
        ? await db().sql`INSERT INTO pai_cloud_boards (id, owner_id, title, envelope) VALUES (${body.id}, ${visitor.id}, ${body.envelope.board.title}, ${payload}::jsonb) ON CONFLICT (id) DO NOTHING RETURNING id, revision, updated_at`
        : await db().sql`UPDATE pai_cloud_boards SET title = ${body.envelope.board.title}, envelope = ${payload}::jsonb, revision = revision + 1, updated_at = now() WHERE id = ${body.id} AND owner_id = ${visitor.id} AND revision = ${body.expectedRevision} RETURNING id, revision, updated_at`
      if (!rows[0]) throw new HttpError(409, "This cloud board changed in another tab. Open the cloud copy or save your local work as a new board.")
      return json(rows[0])
    }
    const board = /^boards\/([a-f0-9-]{36})(?:\/(share|shares))?$/.exec(path)
    if (board) {
      const rows = await db().sql`SELECT id, title, envelope, revision, updated_at FROM pai_cloud_boards WHERE id = ${board[1]} AND owner_id = ${visitor.id}`
      const owned = rows[0]
      if (!owned) throw new HttpError(404, "Workspace not found in this session.")
      if (!board[2] && request.method === "GET") return json(owned)
      if (!board[2] && request.method === "DELETE") {
        await db().sql`DELETE FROM pai_cloud_boards WHERE id = ${board[1]} AND owner_id = ${visitor.id}`
        return json({ deleted: true })
      }
      if (board[2] === "share" && request.method === "POST") {
        const token = randomBytes(32).toString("hex")
        await db().sql`INSERT INTO pai_board_shares (token_hash, board_id, owner_id, title, envelope) VALUES (${digest(token)}, ${board[1]}, ${visitor.id}, ${owned.title}, ${JSON.stringify(owned.envelope)}::jsonb)`
        return json({ token, url: `${new URL(request.url).origin}/published/${token}` }, 201)
      }
      if (board[2] === "shares" && request.method === "DELETE") {
        await db().sql`UPDATE pai_board_shares SET revoked_at = now() WHERE board_id = ${board[1]} AND owner_id = ${visitor.id} AND revoked_at IS NULL`
        return json({ revoked: true })
      }
    }
    throw new HttpError(404, "Endpoint not found.")
  } catch (error) { return failure(error) }
}
