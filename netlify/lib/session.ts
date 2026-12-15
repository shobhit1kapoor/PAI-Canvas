import { createHash, randomBytes } from "node:crypto"
import { db } from "./database.ts"
import { HttpError, requireSameOrigin } from "./http.ts"


const COOKIE = "pai_workspace"


/** Store only a digest of bearer credentials in durable records. */
export const digest = (value: string): string => createHash("sha256").update(value).digest("hex")


/** Resolve a private visitor workspace, optionally minting a new opaque session. */
export async function session(request: Request, create = false): Promise<{ id: string; cookie?: string }> {
  const token = request.headers.get("cookie")?.split(";").map(s => s.trim()).find(s => s.startsWith(`${COOKIE}=`))?.slice(COOKIE.length + 1)
  if (token && /^[a-f0-9]{64}$/.test(token)) {
    const found = await db().sql<{ id: string }>`SELECT id FROM pai_guest_sessions WHERE token_hash = ${digest(token)} AND expires_at > now()`
    if (found[0]) return { id: found[0].id }
  }
  if (!create) throw new HttpError(401, "Your workspace session expired. Start a new session; local boards remain on this device.")
  requireSameOrigin(request)
  const raw = randomBytes(32).toString("hex")
  const rows = await db().sql<{ id: string }>`INSERT INTO pai_guest_sessions (token_hash) VALUES (${digest(raw)}) RETURNING id`
  const secure = new URL(request.url).protocol === "https:" ? "; Secure" : ""
  return { id: rows[0].id, cookie: `${COOKIE}=${raw}; HttpOnly; SameSite=Lax; Path=/; Max-Age=2592000${secure}` }
}


/** Reserve one model call across shared quota windows in a single transaction. */
export async function reserveAiCall(sessionId: string, clientIp: string): Promise<void> {
  const positive = (value: string | undefined, fallback: number) => /^\d+$/.test(value ?? "") && Number(value) > 0 ? Number(value) : fallback
  const client = await db().pool.connect()
  try {
    await client.query("BEGIN")
    // A stable order prevents deadlocks between requests sharing multiple windows.
    const limits: [string, number][] = [
      ["global", positive(process.env.PAI_DAILY_AI_CALLS, 1500)],
      [`ip:${digest(clientIp)}`, positive(process.env.PAI_IP_DAILY_AI_CALLS, 250)],
      [`session:${sessionId}`, positive(process.env.PAI_GUEST_DAILY_AI_CALLS, 100)],
    ]
    for (const [scope, limit] of limits) {
      const result = await client.query(
        `INSERT INTO pai_ai_usage (scope, day, calls) VALUES ($1, current_date, 1)
         ON CONFLICT (scope, day) DO UPDATE SET calls = pai_ai_usage.calls + 1
         WHERE pai_ai_usage.calls < $2 RETURNING calls`, [scope, limit],
      )
      if (result.rowCount !== 1) throw new HttpError(429, "Today's managed AI allowance has been reached. Your boards remain editable; you can also use your own model key in Services.")
    }
    await client.query("COMMIT")
  } catch (error) { await client.query("ROLLBACK"); throw error } finally { client.release() }
}
