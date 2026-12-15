import { beforeEach, describe, expect, it } from "vitest"
import { getLocalStores } from "@/features/local-stores"
import { resetIdb } from "@/test/canvas"
import { validateApplet } from "@/features/applet/compile"
import { captureWorkspace, importWorkspace } from "./workspace-snapshot"
import { createWorkTemplate, TASK_TRACKER_SOURCE } from "./templates"
import { worldToScreen } from "@canvas-harness/core"
import { loadViewport, viewportScopeKey } from "@/features/board/harness/canvas/viewport-storage"


describe("workspaces preserve the existing canvas and companion data", () => {
  beforeEach(resetIdb)

  it("ships a working declarative task tracker", () => {
    expect(validateApplet(TASK_TRACKER_SOURCE)).toEqual({ ok: true })
  })

  it("creates independent samples and restores chats, document chunks, and applet state without collisions", async () => {
    const original = await createWorkTemplate("launch")
    const { engine, chats } = await getLocalStores()
    const initial = await captureWorkspace(original)
    const camera = loadViewport(viewportScopeKey(original))!
    expect(camera.z).toBe(0.58)
    const first = initial.content.nodes[0]
    const screen = worldToScreen({ x: first.x, y: first.y }, camera)
    expect(screen.x).toBeGreaterThan(20)
    expect(screen.y).toBeGreaterThan(70)
    const applet = initial.content.nodes.find(node => node.type === "applet")!
    await engine.put("mini_app_state", { noteId: applet.id, state: { tasks: [{ id: "custom", text: "Customer task", done: true }] } })
    await engine.put("documents", { id: "doc-one", boardId: original, title: "Brief.pdf", pages: 1, createdAt: 1 })
    await engine.put("chunks", { chunkId: "chunk-one", docId: "doc-one", boardId: original, index: 0, text: "The original evidence." })
    await chats.saveTranscript("chat-one", original, [{ id: "message-one", chatUid: "chat-one", role: "user", content: { markdown: "Keep this discussion" }, properties: {} }])
    const snapshot = await captureWorkspace(original)
    const restoredId = await importWorkspace(snapshot)
    const restored = await captureWorkspace(restoredId)
    const restoredCamera = loadViewport(viewportScopeKey(restoredId))!
    const restoredScreen = worldToScreen({ x: restored.content.nodes[0].x, y: restored.content.nodes[0].y }, restoredCamera)
    expect(restoredScreen.x).toBeGreaterThan(20)
    expect(restoredScreen.y).toBeGreaterThan(70)
    expect(restoredId).not.toBe(original)
    expect(restored.content.nodes).toHaveLength(snapshot.content.nodes.length)
    expect(restored.content.nodes.every(node => !snapshot.content.nodes.some(source => source.id === node.id))).toBe(true)
    expect(restored.appletStates[0].state).toEqual(snapshot.appletStates[0].state)
    expect(restored.appletStates[0].noteId).not.toBe(applet.id)
    expect(restored.documents[0].boardId).toBe(restoredId)
    expect(restored.documents[0].id).not.toBe("doc-one")
    expect(restored.chunks[0].docId).toBe(restored.documents[0].id)
    expect(restored.messages[0].chatUid).toBe(restored.chats[0].id)
    expect(restored.messages[0].content.markdown).toBe("Keep this discussion")
    expect((await captureWorkspace(original)).appletStates[0].noteId).toBe(applet.id)
  })
})
