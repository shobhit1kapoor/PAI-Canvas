import { timingSafeEqual } from "node:crypto"
import { HttpError } from "./http.ts"
import { db } from "./database.ts"
import { digest } from "./session.ts"


/** Authenticate private service calls without exposing provider credentials. */
export async function requireBackend(request: Request): Promise<void> {
  const secret = process.env.PAI_BACKEND_RELAY_SECRET
  const provided = request.headers.get("authorization")?.replace(/^Bearer /, "") ?? ""
  const stored = secret ? digest(secret) : (await db().sql<{ token_hash: string }>`SELECT token_hash FROM pai_service_credentials WHERE name = 'backend'`)[0]?.token_hash
  const actual = digest(provided)
  if (!provided || !stored || stored.length !== actual.length || !timingSafeEqual(Buffer.from(actual), Buffer.from(stored))) throw new HttpError(401, "Unauthorized service request.")
}
