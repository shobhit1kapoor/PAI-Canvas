import assert from "node:assert/strict"
import { after, test } from "node:test"
import { randomUUID } from "node:crypto"
import { db } from "../lib/database.ts"
import { handleGateway, foldToolDelta } from "../lib/gateway.ts"
import { handleWorkspace } from "../lib/workspace.ts"
import { reserveAiCall } from "../lib/session.ts"


const origin = "http://localhost:8890"
const owners: string[] = []
const req = (path: string, method = "GET", cookie = "", body?: unknown, site = origin) => new Request(`${origin}/api/workspace/${path}`, {
  method, headers: { origin: site, cookie, ...(body ? { "Content-Type": "application/json" } : {}) }, ...(body ? { body: JSON.stringify(body) } : {}),
})
const snapshot = {
  version: 1, board: { id: randomUUID(), title: "Private test board" },
  content: { schemaVersion: 1, nodes: [], edges: [], groups: [] },
  chats: [], messages: [], documents: [], chunks: [], appletStates: [], memories: [],
}


test("indexed tool fragments preserve the full tool identity and JSON arguments", () => {
  const slots = new Map()
  foldToolDelta(slots, { index: 1, id: "call-b", function: { name: "write_", arguments: '{"content":' } })
  foldToolDelta(slots, { index: 0, id: "call-a", function: { name: "get_note", arguments: "{}" } })
  const result = foldToolDelta(slots, { index: 1, function: { name: "note", arguments: '"hello"}' } })
  assert.equal(result.id, "call-b")
  assert.equal(result.function.name, "write_note")
  assert.deepEqual(JSON.parse(result.function.arguments), { content: "hello" })
})


test("cross-origin writes fail before creating any visitor or board", async () => {
  assert.equal((await handleWorkspace(req("session", "POST", "", undefined, "https://attacker.example"))).status, 403)
})


test("gateway rejects arbitrary models and invalid payloads before inference", async () => {
  const request = new Request(`${origin}/api/gateway/llm`, { method: "POST", headers: { "Content-Type": "application/json", origin }, body: JSON.stringify({ model: "unapproved-model", messages: [{ role: "user", content: "Hello" }] }) })
  assert.equal((await handleGateway(request)).status, 400)
})


test("gateway status reports readiness without exposing credentials", async () => {
  const response = await handleGateway(new Request(`${origin}/api/gateway/status`))
  assert.equal(response.status, 200)
  const payload = await response.json() as { data: { providers: Record<string, boolean> } }
  assert.deepEqual(Object.keys(payload.data.providers).sort(), ["anthropic", "netlifyGateway", "openai", "openrouter"])
  assert.ok(Object.values(payload.data.providers).every(value => typeof value === "boolean"))
  assert.doesNotMatch(JSON.stringify(payload), /key|https?:\/\//i)
})


test("real Postgres: ownership, revisions, published snapshots, and revoke", { skip: !process.env.DATABASE_URL }, async () => {
  const response = await handleWorkspace(req("session", "POST"))
  assert.equal(response.status, 200)
  const cookie = response.headers.get("set-cookie")!.split(";")[0]
  assert.match(response.headers.get("set-cookie")!, /HttpOnly/)
  const second = await handleWorkspace(req("session", "POST"))
  const otherCookie = second.headers.get("set-cookie")!.split(";")[0]
  const id = randomUUID()
  const create = await handleWorkspace(req("boards", "PUT", cookie, { id, expectedRevision: 0, envelope: snapshot }))
  assert.equal(create.status, 200)
  assert.equal((await handleWorkspace(req(`boards/${id}`, "GET", otherCookie))).status, 404)
  assert.equal((await handleWorkspace(req("boards", "PUT", otherCookie, { id, expectedRevision: 1, envelope: snapshot }))).status, 409)
  assert.equal((await handleWorkspace(req("boards", "PUT", cookie, { id, expectedRevision: 1, envelope: snapshot }))).status, 200)
  assert.equal((await handleWorkspace(req("boards", "PUT", cookie, { id, expectedRevision: 1, envelope: snapshot }))).status, 409)
  const published = await handleWorkspace(req(`boards/${id}/share`, "POST", cookie))
  const { data } = await published.json() as { data: { token: string } }
  assert.equal((await handleWorkspace(req(`shares/${data.token}`))).status, 200)
  // Subsequent private saves do not mutate the published snapshot.
  const changed = { ...snapshot, board: { ...snapshot.board, title: "Changed privately" } }
  assert.equal((await handleWorkspace(req("boards", "PUT", cookie, { id, expectedRevision: 2, envelope: changed }))).status, 200)
  const publicCopy = await (await handleWorkspace(req(`shares/${data.token}`))).json() as { data: { title: string } }
  assert.equal(publicCopy.data.title, "Private test board")
  assert.equal((await handleWorkspace(req(`boards/${id}/shares`, "DELETE", cookie))).status, 200)
  assert.equal((await handleWorkspace(req(`shares/${data.token}`))).status, 404)
  await handleWorkspace(req(`boards/${id}`, "DELETE", cookie))
})


test("real Postgres: a later quota rejection rolls back earlier window increments", { skip: !process.env.DATABASE_URL }, async () => {
  const scope = randomUUID()
  owners.push(`session:${scope}`)
  const before = await db().pool.query("SELECT calls FROM pai_ai_usage WHERE scope = 'global' AND day = current_date")
  const initial = before.rows[0]?.calls ?? 0
  process.env.PAI_GUEST_DAILY_AI_CALLS = "1"
  try {
    await reserveAiCall(scope, "test-local")
    await assert.rejects(() => reserveAiCall(scope, "test-local"), /allowance/)
    const after = await db().pool.query("SELECT calls FROM pai_ai_usage WHERE scope = 'global' AND day = current_date")
    assert.equal(after.rows[0].calls, initial + 1)
  } finally { delete process.env.PAI_GUEST_DAILY_AI_CALLS }
})


after(async () => {
  if (!process.env.DATABASE_URL) return
  for (const owner of owners) await db().pool.query("DELETE FROM pai_ai_usage WHERE scope = $1", [owner])
  await db().pool.end()
})
