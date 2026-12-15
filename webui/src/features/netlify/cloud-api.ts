import { netlifyFetch } from "./runtime"
import { captureWorkspace, type WorkspaceSnapshot } from "./workspace-snapshot"


export type CloudBoard = { id: string; title: string; revision: number; updated_at: string }
type Binding = { id: string; revision: number }
const PREFIX = "pai.cloud.v1:"


/** Versioned local linkage; board contents remain in the shared storage engine. */
function binding(boardId: string): Binding | null {
  try {
    const value: unknown = JSON.parse(localStorage.getItem(PREFIX + boardId) ?? "null")
    return value && typeof value === "object" && "id" in value && "revision" in value && typeof value.id === "string" && typeof value.revision === "number" ? value as Binding : null
  } catch { return null }
}


/** Save a complete private snapshot using optimistic concurrency. */
export async function saveCloudBoard(boardId: string, saveAsNew = false): Promise<Binding> {
  const snapshot = await captureWorkspace(boardId)
  const previous = saveAsNew ? null : binding(boardId)
  const response = await netlifyFetch("/api/workspace/boards", {
    method: "PUT", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ id: previous?.id ?? crypto.randomUUID(), expectedRevision: previous?.revision ?? 0, envelope: snapshot }),
  })
  const { data } = await response.json() as { data: Binding }
  localStorage.setItem(PREFIX + boardId, JSON.stringify(data))
  return data
}


/** List private snapshots owned by this visitor session. */
export async function listCloudBoards(): Promise<CloudBoard[]> {
  const response = await netlifyFetch("/api/workspace/boards")
  return ((await response.json()) as { data: { boards: CloudBoard[] } }).data.boards
}


/** Fetch a private snapshot for a non-destructive local restore. */
export async function readCloudBoard(id: string): Promise<WorkspaceSnapshot> {
  const response = await netlifyFetch(`/api/workspace/boards/${id}`)
  return ((await response.json()) as { data: { envelope: WorkspaceSnapshot } }).data.envelope
}


/** Publish the latest saved state as a separate, immutable public snapshot. */
export async function publishCloudBoard(boardId: string): Promise<string> {
  const saved = await saveCloudBoard(boardId)
  const response = await netlifyFetch(`/api/workspace/boards/${saved.id}/share`, { method: "POST" })
  return ((await response.json()) as { data: { url: string } }).data.url
}


/** Revoke every published snapshot of this local board without deleting the private copy. */
export async function revokeCloudShares(boardId: string): Promise<void> {
  const saved = binding(boardId)
  if (!saved) return
  await netlifyFetch(`/api/workspace/boards/${saved.id}/shares`, { method: "DELETE" })
}
