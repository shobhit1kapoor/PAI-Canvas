import type { BoardContent, BoardMeta } from "@/features/board/model"
import { newLocalBoard } from "@/features/board/persist/local/board-registry"
import { BoardPersistence } from "@/features/board/persist/local/board-persistence"
import { getBoardPersistenceRef } from "@/features/board/persist/local/board-persistence-ref"
import type { ChunkRecord, DocumentRecord, MemoryRecord } from "@/features/board/persist/local/idb"
import type { LocalChat, LocalMessage } from "@/features/agent/types/chat"
import { getLocalStores } from "@/features/local-stores"
import { saveViewport, viewportScopeKey } from "@/features/board/harness/canvas/viewport-storage"


export type WorkspaceSnapshot = {
  version: 1
  board: Pick<BoardMeta, "id" | "title" | "context">
  content: BoardContent
  chats: LocalChat[]
  messages: LocalMessage[]
  documents: DocumentRecord[]
  chunks: ChunkRecord[]
  appletStates: { noteId: string; state: unknown }[]
  memories: MemoryRecord[]
}


/** Capture every layer and board-scoped companion store, excluding keys/global memories. */
export async function captureWorkspace(boardId: string): Promise<WorkspaceSnapshot> {
  await getBoardPersistenceRef()?.flush()
  const { engine, boards, chats, memories } = await getLocalStores()
  const meta = await boards.getBoard(boardId)
  if (!meta) throw new Error("This local board could not be found.")
  const persistence = new BoardPersistence(boardId, { engine })
  const range = { lower: boardId, upper: boardId }
  const [content, boardChats, documents, chunks, boardMemories] = await Promise.all([
    persistence.load(), chats.listByBoard(boardId),
    engine.list<DocumentRecord>("documents", { index: "by-board", range }),
    engine.list<ChunkRecord>("chunks", { index: "by-board", range }),
    memories.list("board", boardId),
  ])
  const [messages, states] = await Promise.all([
    Promise.all(boardChats.map(chat => engine.list<LocalMessage>("chat_messages", { range: { lower: [chat.id, ""], upper: [chat.id, "\uffff"] } }))),
    Promise.all(content.nodes.map(node => engine.get<{ noteId: string; state: unknown }>("mini_app_state", node.id))),
  ])
  persistence.close()
  return {
    version: 1, board: { id: meta.id, title: meta.title, context: meta.context }, content,
    chats: boardChats, messages: messages.flat(), documents, chunks, memories: boardMemories,
    appletStates: states.filter((state): state is { noteId: string; state: unknown } => !!state),
  }
}


/** Allocate fresh identities so imports never overwrite existing boards or widget state. */
export function duplicateSnapshot(snapshot: WorkspaceSnapshot): { board: BoardMeta; snapshot: WorkspaceSnapshot } {
  const board = newLocalBoard(snapshot.board.title, Date.now())
  const ids = new Map<string, string>([[snapshot.board.id, board.id]])
  const entities = [
    ...snapshot.content.nodes, ...snapshot.content.edges, ...snapshot.content.groups,
    ...snapshot.chats, ...snapshot.documents, ...snapshot.memories,
  ]
  for (const entity of entities) if (typeof entity.id === "string") ids.set(entity.id, crypto.randomUUID())
  for (const chunk of snapshot.chunks) ids.set(chunk.chunkId, crypto.randomUUID())
  const remap = (value: unknown): unknown => {
    if (typeof value === "string") return ids.get(value) ?? value.replace(/[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}/gi, id => ids.get(id) ?? id)
    if (Array.isArray(value)) return value.map(remap)
    if (value && typeof value === "object") return Object.fromEntries(Object.entries(value).map(([key, entry]) => [key, remap(entry)]))
    return value
  }
  const copy = remap(snapshot) as WorkspaceSnapshot
  for (const memory of copy.memories) memory.bucket = `board:${board.id}`
  return { board: { ...board, context: copy.board.context }, snapshot: copy }
}


/** Restore atomically into a new local board; the source and any unsaved local edits survive. */
export async function importWorkspace(source: WorkspaceSnapshot): Promise<string> {
  if (source.version !== 1 || !Array.isArray(source.content?.nodes) || !source.board?.title) throw new Error("This workspace format is not supported.")
  const { board, snapshot } = duplicateSnapshot(source)
  const { engine } = await getLocalStores()
  await engine.tx(["boards", "snapshots", "chats", "chat_messages", "documents", "chunks", "mini_app_state", "memories"], async transaction => {
    await transaction.put("boards", board)
    await transaction.put("snapshots", { content: snapshot.content, seq: 0 }, board.id)
    for (const record of snapshot.chats) await transaction.put("chats", record)
    for (const record of snapshot.messages) await transaction.put("chat_messages", { ...record, streaming: false })
    for (const record of snapshot.documents) await transaction.put("documents", record)
    for (const record of snapshot.chunks) await transaction.put("chunks", record)
    for (const record of snapshot.appletStates) await transaction.put("mini_app_state", record)
    for (const record of snapshot.memories) await transaction.put("memories", record)
  })
  const rootNodes = snapshot.content.nodes.filter(node => !node.data?.parentId)
  if (rootNodes.length && typeof window !== "undefined") {
    const minX = Math.min(...rootNodes.map(node => node.x))
    const minY = Math.min(...rootNodes.map(node => node.y))
    const width = Math.max(...rootNodes.map(node => node.x + node.w)) - minX
    const height = Math.max(...rootNodes.map(node => node.y + node.h)) - minY
    const availableWidth = Math.max(300, window.innerWidth - 100)
    const availableHeight = Math.max(220, window.innerHeight - 240)
    const z = Math.min(0.85, availableWidth / (width + 100), availableHeight / (height + 80))
    try { saveViewport(viewportScopeKey(board.id), { x: minX - 50 / z, y: minY - 100 / z, z }) }
    catch { /* A full browser preference store must not invalidate the committed board copy. */ }
  }
  return board.id
}
